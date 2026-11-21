import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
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

  /**
   * Runs a read of special-category data and, when it is refused (403), leaves a row in
   * `audit_log` anyway: the refusal rolls back the read's own transaction, so the row is written
   * in a new one. Who tried to read a health note or a plan without the right is part of the trace.
   */
  async recordingRefusal<T>(
    context: SchoolContext,
    refusal: ActionRecord,
    run: () => Promise<T>,
  ): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === HttpStatus.FORBIDDEN) {
        const response = error.getResponse() as { error?: { code?: string } };
        await withTenant(this.db, context.schoolId, (tx) =>
          tx.insert(auditLog).values({
            id: newId('audit'),
            schoolId: context.schoolId,
            actorId: context.userId,
            actorKind: 'human',
            action: refusal.action,
            targetId: refusal.targetId,
            details: {
              ...refusal.details,
              refused: response.error?.code ?? 'forbidden',
              signInMethod: context.signInMethod,
            },
          }),
        );
      }
      throw error;
    }
  }

  /**
   * A read of special-category data (GDPR art. 9: plans, health, discipline, religion and
   * exemptions): the read leaves a row in `audit_log` in its own transaction, without the
   * content (ids, counts, `studentId`), and a refusal leaves `refusal` (SEC-10). Never
   * `read` around `specialRelation()`: `scripts/check-special-reads.mjs` fails the check.
   */
  recordedRead<T>(
    context: SchoolContext,
    refusal: ActionRecord,
    work: (tx: TenantTransaction) => Promise<{ result: T; record: ActionRecord }>,
  ): Promise<T> {
    return this.recordingRefusal(context, refusal, () => this.write(context, work));
  }

  /**
   * A write done by the system for a school, not by a person (a signed callback of the payment
   * partner): audited with `actorKind: 'system'` and no actor.
   */
  system<T>(
    schoolId: SchoolContext['schoolId'],
    work: (tx: TenantTransaction) => Promise<{ result: T; record: ActionRecord }>,
  ): Promise<T> {
    return withTenant(this.db, schoolId, async (tx) => {
      const { result, record } = await work(tx);
      await tx.insert(auditLog).values({
        id: newId('audit'),
        schoolId,
        actorId: null,
        actorKind: 'system',
        action: record.action,
        targetId: record.targetId,
        details: { ...record.details },
      });
      return result;
    });
  }
}
