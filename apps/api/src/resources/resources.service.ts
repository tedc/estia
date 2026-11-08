import { Injectable } from '@nestjs/common';
import type {
  BookedResource,
  BookResource,
  CancelRequest,
  CreatedResponse,
  CreateResource,
  PendingBooking,
  RejectBooking,
  Resource,
  ResourceApproval,
  ResourceBooking,
} from '@registro/contracts';
import {
  resourceBookings,
  resources,
  type TenantTransaction,
  timetableEntries,
  users,
} from '@registro/db';
import {
  type BookingRules,
  bookingDates,
  checkResourceBooking,
  entriesOn,
  type LessonInResource,
  lessonInTheWay,
  newId,
  weeklyBookings,
} from '@registro/domain';
import { and, asc, eq, gt, isNull, lt } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  isAdmin,
  PRESIDENZA_ROLES,
  requireAnyRole,
  STAFF_ROLES,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { bookingRulesOf } from '../school-settings/criteria';
import { bellTimesOn, campusOfClass } from '../timetable/day-hours';

const REFUSALS = {
  ends_before_start: 'La fine deve seguire l’inizio.',
  in_the_past: 'Non si prenota nel passato.',
  until_before_start: 'L’ultima settimana non può precedere la prima.',
} as const;

const tooLong = (minutes: number) =>
  `Una prenotazione dura al massimo ${minutes % 60 === 0 ? `${minutes / 60} ore` : `${minutes} minuti`}: è la scelta della scuola.`;

/** Who approves the bookings of the resources that need it, by the school's choice. */
const approverRoles = (rules: BookingRules) =>
  rules.approvers === 'presidenza' ? PRESIDENZA_ROLES : ADMIN_ROLES;

type BookingRow = typeof resourceBookings.$inferSelect;

/**
 * Rooms and resources (laboratories, gym, devices) booked by the staff. The database refuses two
 * standing bookings of the same resource at the same time (409 `overlaps`), even concurrent ones;
 * a weekly booking is all or nothing. A lesson of the timetable held in the resource makes it not
 * bookable in that hour (409 `resource_in_timetable`), and the bookings of a resource that needs
 * approval stay `pending` until who the school chose approves them. The rules are the school's
 * (`/school/booking-settings`).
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
        needsApproval: input.needsApproval ?? false,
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
        needsApproval: r.needsApproval,
        cancellation: cancellationOf(r),
      }));
    });
  }

  /** Whether the bookings of a resource wait for approval: from now on, not the past ones. */
  setApproval(ctx: SchoolContext, id: string, input: ResourceApproval): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await this.resource(tx, id);
      await tx
        .update(resources)
        .set({ needsApproval: input.needsApproval })
        .where(eq(resources.id, id));
      return {
        result: { id },
        record: { action: 'resource.set_approval', targetId: id, details: { ...input } },
      };
    });
  }

  book(ctx: SchoolContext, resourceId: string, input: BookResource): Promise<BookedResource> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const resource = await this.resource(tx, resourceId);
      if (resource.cancelledAt)
        throw unprocessable('resource_retired', 'La risorsa non è più prenotabile.');
      const rules = await bookingRulesOf(tx);
      const first = { startsAt: new Date(input.startsAt), endsAt: new Date(input.endsAt) };
      const check = checkResourceBooking({
        ...first,
        now: new Date(),
        maxMinutes: rules.maxMinutes,
      });
      if (!check.ok)
        throw badRequest(
          check.reason,
          check.reason === 'too_long' ? tooLong(rules.maxMinutes) : REFUSALS[check.reason],
        );
      let occurrences = [first];
      if (input.repeat) {
        const weekly = weeklyBookings(first, input.repeat.until, rules.maxRepeatWeeks);
        if (!weekly.ok)
          throw badRequest(
            weekly.reason,
            weekly.reason === 'too_many_repeats'
              ? `Una prenotazione settimanale copre al massimo ${rules.maxRepeatWeeks} settimane: è la scelta della scuola.`
              : REFUSALS[weekly.reason],
          );
        occurrences = weekly.occurrences;
      }
      await this.refuseTimetableHours(tx, resource, occurrences, rules);
      const ids = occurrences.map(() => newId('resourceBooking'));
      const id = ids[0] as string;
      const status = resource.needsApproval ? ('pending' as const) : ('approved' as const);
      // One statement: the exclusion constraint refuses the whole series if one week is taken.
      await tx.insert(resourceBookings).values(
        occurrences.map((o, i) => ({
          id: ids[i] as string,
          schoolId: ctx.schoolId,
          resourceId,
          startsAt: o.startsAt,
          endsAt: o.endsAt,
          purpose: input.purpose,
          classGroupId: input.classGroupId ?? null,
          bookedBy: ctx.userId,
          seriesId: input.repeat ? id : null,
          status,
        })),
      );
      return {
        result: { id, ids, status },
        record: {
          action: 'resource.book',
          targetId: id,
          details: {
            resourceId,
            startsAt: input.startsAt,
            endsAt: input.endsAt,
            status,
            ...(input.repeat ? { repeat: input.repeat, ids } : {}),
          },
        },
      };
    });
  }

  /** A lesson of the timetable held in the resource takes it: 409 `resource_in_timetable`. */
  private async refuseTimetableHours(
    tx: TenantTransaction,
    resource: typeof resources.$inferSelect,
    occurrences: readonly { startsAt: Date; endsAt: Date }[],
    rules: BookingRules,
  ): Promise<void> {
    if (!rules.timetableBlocks) return;
    const entries = await tx
      .select()
      .from(timetableEntries)
      .where(eq(timetableEntries.resourceId, resource.id));
    if (entries.length === 0) return;
    // A lesson keeps the bell times of its class's campus, not of the room's (as day-hours.ts):
    // cached per class and per (date, campus), so a weekly series reads each schedule once.
    const campuses = new Map<string, string | null>();
    const bellsCache = new Map<string, Awaited<ReturnType<typeof bellTimesOn>>>();
    const bellsFor = async (date: string, classGroupId: string) => {
      if (!campuses.has(classGroupId))
        campuses.set(classGroupId, await campusOfClass(tx, classGroupId));
      const campusId = campuses.get(classGroupId) ?? null;
      const key = `${date}|${campusId ?? ''}`;
      let bells = bellsCache.get(key);
      if (!bells) {
        bells = await bellTimesOn(tx, date, campusId);
        bellsCache.set(key, bells);
      }
      return bells;
    };
    for (const occurrence of occurrences) {
      const lessons: LessonInResource[] = [];
      for (const date of bookingDates(occurrence)) {
        for (const e of entriesOn(entries, date)) {
          const bells = await bellsFor(date, e.classGroupId);
          lessons.push({
            date,
            slot: e.slot,
            start: bells.find((b) => b.slot === e.slot)?.start ?? null,
            durationMinutes: e.durationMinutes,
          });
        }
      }
      const lesson = lessonInTheWay(occurrence, lessons, rules);
      if (lesson)
        throw conflict(
          'resource_in_timetable',
          `Il ${lesson.date.split('-').reverse().join('/')} alla ${lesson.slot}ª ora la risorsa è occupata da una lezione dell’orario.`,
        );
    }
  }

  /** Approves a pending booking: only who the school chose (office or presidenza). */
  approve(ctx: SchoolContext, id: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      requireAnyRole(ctx, approverRoles(await bookingRulesOf(tx)));
      await this.pending(tx, id);
      await tx
        .update(resourceBookings)
        .set({ status: 'approved', approvedBy: ctx.userId, approvedAt: new Date() })
        .where(and(eq(resourceBookings.id, id), eq(resourceBookings.status, 'pending')));
      return {
        result: { id },
        record: { action: 'resource.approve_booking', targetId: id, details: {} },
      };
    });
  }

  /** Refuses a pending booking: it is cancelled with the reason, and the slot is free again. */
  reject(ctx: SchoolContext, id: string, input: RejectBooking): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      requireAnyRole(ctx, approverRoles(await bookingRulesOf(tx)));
      await this.pending(tx, id);
      await tx
        .update(resourceBookings)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(resourceBookings.id, id));
      return {
        result: { id },
        record: { action: 'resource.reject_booking', targetId: id, details: { ...input } },
      };
    });
  }

  /** The bookings waiting for approval in the whole school, the nearest first. */
  pendingBookings(ctx: SchoolContext): Promise<PendingBooking[]> {
    return this.actions.read(ctx, async (tx) => {
      requireAnyRole(ctx, approverRoles(await bookingRulesOf(tx)));
      const rows = await tx
        .select({ b: resourceBookings, name: users.displayName, resourceName: resources.name })
        .from(resourceBookings)
        .innerJoin(users, eq(users.id, resourceBookings.bookedBy))
        .innerJoin(resources, eq(resources.id, resourceBookings.resourceId))
        .where(
          and(
            eq(resourceBookings.status, 'pending'),
            isNull(resourceBookings.cancelledAt),
            gt(resourceBookings.endsAt, new Date()),
          ),
        )
        .orderBy(asc(resourceBookings.startsAt));
      return rows.map(({ b, name, resourceName }) => ({ ...bookingOf(b, name), resourceName }));
    });
  }

  private async pending(tx: TenantTransaction, id: string): Promise<BookingRow> {
    const [row] = await tx.select().from(resourceBookings).where(eq(resourceBookings.id, id));
    if (!row) throw notFound('resource_booking_not_found', 'Prenotazione inesistente.');
    if (row.cancelledAt || row.status !== 'pending')
      throw conflict('booking_not_pending', 'La prenotazione non è in attesa di approvazione.');
    return row;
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

  /** The standing bookings of a resource between two instants (no end: all the next ones). */
  bookings(
    ctx: SchoolContext,
    resourceId: string,
    from: Date,
    to: Date | null,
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
            to ? lt(resourceBookings.startsAt, to) : undefined,
            gt(resourceBookings.endsAt, from),
          ),
        )
        .orderBy(asc(resourceBookings.startsAt));
      return rows.map(({ b, name }) => bookingOf(b, name));
    });
  }

  private async resource(tx: TenantTransaction, id: string) {
    const [row] = await tx.select().from(resources).where(eq(resources.id, id));
    if (!row) throw notFound('resource_not_found', 'Risorsa inesistente.');
    return row;
  }
}

function bookingOf(b: BookingRow, bookedByName: string): ResourceBooking {
  return {
    id: b.id,
    resourceId: b.resourceId,
    startsAt: b.startsAt.toISOString(),
    endsAt: b.endsAt.toISOString(),
    purpose: b.purpose,
    classGroupId: b.classGroupId,
    bookedBy: b.bookedBy,
    bookedByName,
    seriesId: b.seriesId,
    status: b.status,
    approvedBy: b.approvedBy,
    approvedAt: b.approvedAt?.toISOString() ?? null,
    cancellation: cancellationOf(b),
  };
}
