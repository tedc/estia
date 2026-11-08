import { Injectable } from '@nestjs/common';
import type {
  CreatedResponse,
  SaveSchoolNotificationDefaults,
  SchoolNotificationDefault,
} from '@registro/contracts';
import { schoolNotificationDefaults } from '@registro/db';
import { preferenceMatrix, registerDefaultMode } from '@registro/domain';
import { sql } from 'drizzle-orm';
import { PRESIDENZA_ROLES, requireAnyRole, STAFF_ROLES } from '../common/access';
import { SchoolActions } from '../common/actions';
import { schoolNotificationDefaultsOf } from '../common/notify';
import type { SchoolContext } from '../school-context/school-context';

/**
 * How the school notifies whoever has not chosen (CONF-3): for each kind and channel, at once, in
 * the daily digest or not at all. The register only suggests a starting point; the presidenza
 * decides, every change audited. A person's own choice still wins.
 */
@Injectable()
export class SchoolNotificationDefaultsService {
  constructor(private readonly actions: SchoolActions) {}

  list(ctx: SchoolContext): Promise<SchoolNotificationDefault[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) =>
      preferenceMatrix([], await schoolNotificationDefaultsOf(tx)).map((p) => ({
        ...p,
        registerMode: registerDefaultMode(p.kind, p.channel),
      })),
    );
  }

  save(ctx: SchoolContext, input: SaveSchoolNotificationDefaults): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await tx
        .insert(schoolNotificationDefaults)
        .values(input.defaults.map((d) => ({ schoolId: ctx.schoolId, ...d })))
        .onConflictDoUpdate({
          target: [
            schoolNotificationDefaults.schoolId,
            schoolNotificationDefaults.kind,
            schoolNotificationDefaults.channel,
          ],
          set: { mode: sql`excluded.mode`, updatedAt: new Date() },
        });
      return {
        result: { id: ctx.schoolId },
        record: {
          action: 'school.notification_defaults',
          targetId: ctx.schoolId,
          details: { defaults: input.defaults },
        },
      };
    });
  }
}
