import { Injectable } from '@nestjs/common';
import type {
  BookResource,
  CancelRequest,
  CreatedResponse,
  CreateResource,
  Resource,
  ResourceBooking,
} from '@registro/contracts';
import { resourceBookings, resources, type TenantTransaction, users } from '@registro/db';
import { checkResourceBooking, newId } from '@registro/domain';
import { and, asc, eq, gt, isNull, lt } from 'drizzle-orm';
import { ADMIN_ROLES, isAdmin, requireAnyRole, STAFF_ROLES } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

const REFUSALS = {
  ends_before_start: 'La fine deve seguire l’inizio.',
  in_the_past: 'Non si prenota nel passato.',
  too_long: 'Una prenotazione dura al massimo una giornata.',
} as const;

/**
 * Rooms and resources (laboratories, gym, devices) booked by the staff. The database refuses two
 * standing bookings of the same resource at the same time (409 `overlaps`), even concurrent ones.
 */
@Injectable()
export class ResourcesService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateResource): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('resource');
    return this.actions.write(ctx, async (tx) => {
      await tx.insert(resources).values({
        id,
        schoolId: ctx.schoolId,
        kind: input.kind,
        name: input.name,
        campusId: input.campusId ?? null,
        capacity: input.capacity ?? null,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'resource.create', targetId: id, details: { ...input } },
      };
    });
  }

  list(ctx: SchoolContext): Promise<Resource[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(resources)
        .orderBy(asc(resources.kind), asc(resources.name));
      return rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        name: r.name,
        campusId: r.campusId,
        capacity: r.capacity,
        cancellation: cancellationOf(r),
      }));
    });
  }

  book(ctx: SchoolContext, resourceId: string, input: BookResource): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ROLES);
    const id = newId('resourceBooking');
    return this.actions.write(ctx, async (tx) => {
      const resource = await this.resource(tx, resourceId);
      if (resource.cancelledAt)
        throw unprocessable('resource_retired', 'La risorsa non è più prenotabile.');
      const check = checkResourceBooking({
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        now: new Date(),
      });
      if (!check.ok) throw badRequest(check.reason, REFUSALS[check.reason]);
      await tx.insert(resourceBookings).values({
        id,
        schoolId: ctx.schoolId,
        resourceId,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        purpose: input.purpose,
        classGroupId: input.classGroupId ?? null,
        bookedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'resource.book',
          targetId: id,
          details: { resourceId, startsAt: input.startsAt, endsAt: input.endsAt },
        },
      };
    });
  }

  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(resourceBookings).where(eq(resourceBookings.id, id));
      if (!row) throw notFound('resource_booking_not_found', 'Prenotazione inesistente.');
      if (!isAdmin(ctx) && row.bookedBy !== ctx.userId)
        throw forbidden(
          'not_your_booking',
          'Annulla la prenotazione chi l’ha fatta o la segreteria.',
        );
      await tx
        .update(resourceBookings)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(resourceBookings.id, id));
      return {
        result: { id },
        record: { action: 'resource.cancel_booking', targetId: id, details: input },
      };
    });
  }

  /** The standing bookings of a resource between two instants. */
  bookings(
    ctx: SchoolContext,
    resourceId: string,
    from: Date,
    to: Date,
  ): Promise<ResourceBooking[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      await this.resource(tx, resourceId);
      const rows = await tx
        .select({ b: resourceBookings, name: users.displayName })
        .from(resourceBookings)
        .innerJoin(users, eq(users.id, resourceBookings.bookedBy))
        .where(
          and(
            eq(resourceBookings.resourceId, resourceId),
            isNull(resourceBookings.cancelledAt),
            lt(resourceBookings.startsAt, to),
            gt(resourceBookings.endsAt, from),
          ),
        )
        .orderBy(asc(resourceBookings.startsAt));
      return rows.map(({ b, name }) => ({
        id: b.id,
        resourceId: b.resourceId,
        startsAt: b.startsAt.toISOString(),
        endsAt: b.endsAt.toISOString(),
        purpose: b.purpose,
        classGroupId: b.classGroupId,
        bookedBy: b.bookedBy,
        bookedByName: name,
        cancellation: cancellationOf(b),
      }));
    });
  }

  private async resource(tx: TenantTransaction, id: string) {
    const [row] = await tx.select().from(resources).where(eq(resources.id, id));
    if (!row) throw notFound('resource_not_found', 'Risorsa inesistente.');
    return row;
  }
}
