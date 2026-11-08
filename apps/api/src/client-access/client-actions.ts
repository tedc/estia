import { Inject, Injectable } from '@nestjs/common';
import { auditLog, type Database, type TenantTransaction, withTenant } from '@registro/db';
import { newId } from '@registro/domain';
import type { ActionRecord } from '../common/actions';
import { DATABASE } from '../common/tokens';
import type { ClientContext } from './client-token.guard';

/**
 * What an external tool does, reads included, in one transaction of the school with its row of
 * `audit_log`: the teacher is the actor (the tool acts with their consent), and the tool and the
 * grant are in the details, so the presidenza sees every call of every tool.
 */
@Injectable()
export class ClientActions {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  act<T>(
    ctx: ClientContext,
    work: (tx: TenantTransaction) => Promise<{ result: T; record: ActionRecord }>,
  ): Promise<T> {
    return withTenant(this.db, ctx.schoolId, async (tx) => {
      const { result, record } = await work(tx);
      await tx.insert(auditLog).values({
        id: newId('audit'),
        schoolId: ctx.schoolId,
        actorId: ctx.userId,
        actorKind: 'human',
        action: record.action,
        targetId: record.targetId,
        details: {
          ...record.details,
          clientId: ctx.clientId,
          grantId: ctx.grantId,
          signInMethod: ctx.signInMethod,
        },
      });
      return result;
    });
  }
}
