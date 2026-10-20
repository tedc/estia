import { Inject, Injectable } from '@nestjs/common';
import { auditLog, type Database, type TenantTransaction, withTenant } from '@registro/db';
import { newId } from '@registro/domain';
import type { SchoolContext } from '../school-context/school-context';
import { DATABASE } from './tokens';

export interface ActionRecord {
  /** Stable action name, e.g. `grade.create`. */
  action: string;
  targetId: string | null;
  details?: Record<string, unknown>;
}

/**
 * The only way the API touches school data: one transaction bound to the school, and for writes
 * an audit row in the same transaction, so an act and its trace commit or fail together.
 */
@Injectable()
export class SchoolActions {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  read<T>(context: SchoolContext, work: (tx: TenantTransaction) => Promise<T>): Promise<T> {
    return withTenant(this.db, context.schoolId, work);
  }

  write<T>(
    context: SchoolContext,
    work: (tx: TenantTransaction) => Promise<{ result: T; record: ActionRecord }>,
  ): Promise<T> {
    return withTenant(this.db, context.schoolId, async (tx) => {
      const { result, record } = await work(tx);
      await tx.insert(auditLog).values({
        id: newId('audit'),
        schoolId: context.schoolId,
        actorId: context.userId,
        actorKind: 'human',
        action: record.action,
        targetId: record.targetId,
        details: { ...record.details, signInMethod: context.signInMethod },
      });
      return result;
    });
  }
}
