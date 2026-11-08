import { Injectable } from '@nestjs/common';
import type {
  Adoption,
  CancelRequest,
  ClassBookList,
  CreatedResponse,
  DecideAdoption,
  ProposeAdoption,
  TextbookCosts,
} from '@registro/contracts';
import {
  classGroups,
  schools,
  schoolYears,
  subjects,
  type TenantTransaction,
  teachings,
  textbookAdoptions,
} from '@registro/db';
import {
  adoptionsCsv,
  booksCost,
  capOfLevel,
  checkAdoptionDecision,
  newId,
  normalizeIsbn,
} from '@registro/domain';
import { and, asc, eq, gte, isNull, lte, or } from 'drizzle-orm';
import {
  isAdmin,
  PRESIDENZA_ROLES,
  requireAnyRole,
  requireClassReadAccess,
  STAFF_ROLES,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { linkDeliberation, requireAuthorisingDeliberation } from '../deliberations/authorising';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { textbookCapsOf, textbookPublicationOf } from '../school-settings/criteria';
import { publishableAdoptions } from './publication';

/**
 * Textbook adoptions: proposed by the teachers of the subject, decided by the teachers' board
 * (recorded by the presidenza with the reference of the deliberation), published to the class.
 */
@Injectable()
export class TextbooksService {
  constructor(private readonly actions: SchoolActions) {}

  propose(ctx: SchoolContext, input: ProposeAdoption): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ROLES);
    const id = newId('textbookAdoption');
    return this.actions.write(ctx, async (tx) => {
      const isbn = normalizeIsbn(input.isbn);
      if (!isbn) throw badRequest('invalid_isbn', 'ISBN non valido: controlla le cifre.');
      if (!isAdmin(ctx) && !(await this.teachesSubject(tx, ctx.userId, input.subjectId)))
        throw forbidden(
          'not_your_subject',
          'Propone un libro chi insegna la materia, o la segreteria.',
        );
      await tx.insert(textbookAdoptions).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        level: input.level,
        section: input.section.toUpperCase(),
        courseId: input.courseId ?? null,
        subjectId: input.subjectId,
        kind: input.kind,
        isbn,
        title: input.title,
        authors: input.authors,
        publisher: input.publisher,
        priceCents: input.priceCents ?? null,
        required: input.required,
        proposedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'textbook.propose', targetId: id, details: { isbn, kind: input.kind } },
      };
    });
  }

  decide(ctx: SchoolContext, id: string, input: DecideAdoption): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const row = await this.adoption(tx, id);
      if (row.cancelledAt)
        throw unprocessable('adoption_withdrawn', 'La proposta è stata ritirata.');
      // A deliberation in the register must be an approved one of the teachers' board (D.Lgs.
      // 297/1994, art. 7): the reference is then taken from it.
      const deliberation = input.deliberationId
        ? await requireAuthorisingDeliberation(tx, input.deliberationId, ['teachers_board'])
        : null;
      const reference = input.reference ?? deliberation?.reference ?? '';
      const check = checkAdoptionDecision({ status: row.status, reference });
      if (!check.ok)
        throw unprocessable(
          check.reason,
          check.reason === 'already_decided'
            ? 'La proposta è già stata decisa.'
            : 'Serve il riferimento alla delibera.',
        );
      await tx
        .update(textbookAdoptions)
        .set({
          status: input.status,
          decidedOn: input.decidedOn,
          decisionReference: reference,
          decisionDeliberationId: deliberation?.id ?? null,
          decidedBy: ctx.userId,
          decidedAt: new Date(),
        })
        .where(eq(textbookAdoptions.id, id));
      if (deliberation) await linkDeliberation(tx, ctx, deliberation.id, 'textbook_adoption', id);
      return {
        result: { id },
        record: { action: 'textbook.decide', targetId: id, details: { ...input } },
      };
    });
  }

  withdraw(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const row = await this.adoption(tx, id);
      if (!isAdmin(ctx) && row.proposedBy !== ctx.userId)
        throw forbidden('not_your_proposal', 'Ritira la proposta chi l’ha fatta o la segreteria.');
      if (row.status !== 'proposed')
        throw unprocessable('already_decided', 'La proposta è già stata decisa.');
      await tx
        .update(textbookAdoptions)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(textbookAdoptions.id, id));
      return {
        result: { id },
        record: { action: 'textbook.withdraw', targetId: id, details: input },
      };
    });
  }

  /** Every proposal and decision of a year (for the staff preparing the teachers' board). */
  list(ctx: SchoolContext, schoolYearId: string): Promise<Adoption[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) =>
      this.rows(tx, eq(textbookAdoptions.schoolYearId, schoolYearId)),
    );
  }

  /** The approved book list of a class, for the class and its families, with the cost. */
  forClass(ctx: SchoolContext, classGroupId: string): Promise<ClassBookList> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassReadAccess(tx, ctx, classGroupId, todayInItaly());
      const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId));
      if (!cls) throw notFound('class_not_found', 'Classe inesistente.');
      const books = (
        await this.rows(
          tx,
          and(
            eq(textbookAdoptions.schoolYearId, cls.schoolYearId),
            eq(textbookAdoptions.level, cls.level),
            eq(textbookAdoptions.section, cls.section),
            eq(textbookAdoptions.status, 'approved'),
          ),
        )
      ).filter((b) => b.courseId === null || b.courseId === cls.courseId);
      const caps = await textbookCapsOf(tx);
      const capCents = capOfLevel(
        caps.capsCents.map((c) => c ?? 0),
        cls.level,
      );
      const cost = booksCost(books, capCents, caps.tolerancePercent);
      return {
        classGroupId,
        books,
        totalCents: cost.totalCents,
        capCents,
        overCap: cost.overCap,
        overTolerance: cost.overTolerance,
        unpricedBooks: cost.unpriced,
      };
    });
  }

  /**
   * What the books of each class of a year cost, proposals and approved ones, against the cap of
   * its year of course: the warning the teachers' board needs before deciding (TXB-1).
   */
  costs(ctx: SchoolContext, schoolYearId: string): Promise<TextbookCosts> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const caps = await textbookCapsOf(tx);
      const classes = await tx
        .select()
        .from(classGroups)
        .where(eq(classGroups.schoolYearId, schoolYearId))
        .orderBy(asc(classGroups.level), asc(classGroups.section));
      const adoptions = (
        await this.rows(tx, eq(textbookAdoptions.schoolYearId, schoolYearId))
      ).filter((a) => a.status !== 'rejected' && !a.cancellation);
      return classes.map((cls) => {
        const books = adoptions.filter(
          (b) =>
            b.level === cls.level &&
            b.section === cls.section &&
            (b.courseId === null || b.courseId === cls.courseId),
        );
        const capCents = capOfLevel(
          caps.capsCents.map((c) => c ?? 0),
          cls.level,
        );
        const cost = booksCost(books, capCents, caps.tolerancePercent);
        return {
          classGroupId: cls.id,
          level: cls.level,
          section: cls.section,
          totalCents: cost.totalCents,
          capCents,
          overCap: cost.overCap,
          overTolerance: cost.overTolerance,
          unpricedBooks: cost.unpriced,
        };
      });
    });
  }

  /**
   * The adopted books of a year as CSV (TXT-4): one row per approved book and class, with the
   * school's codice meccanografico and the separator the school chose.
   */
  exportCsv(ctx: SchoolContext, schoolYearId: string): Promise<{ csv: string; filename: string }> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const [school] = await tx.select({ ministryCode: schools.ministryCode }).from(schools);
      const [year] = await tx
        .select({ label: schoolYears.label })
        .from(schoolYears)
        .where(eq(schoolYears.id, schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const rules = await textbookPublicationOf(tx);
      const code = school?.ministryCode ?? '';
      const csv = adoptionsCsv(
        code,
        await publishableAdoptions(tx, schoolYearId),
        rules.exportSeparator,
      );
      const slug = `${code || 'scuola'}-${year.label}`.replace(/[^A-Za-z0-9-]+/g, '-');
      return { csv, filename: `adozioni-${slug}.csv` };
    });
  }

  private async rows(tx: TenantTransaction, where: ReturnType<typeof and>): Promise<Adoption[]> {
    const rows = await tx
      .select({ a: textbookAdoptions, subjectName: subjects.name })
      .from(textbookAdoptions)
      .innerJoin(subjects, eq(subjects.id, textbookAdoptions.subjectId))
      .where(where)
      .orderBy(asc(textbookAdoptions.level), asc(textbookAdoptions.section), asc(subjects.name));
    return rows.map(({ a, subjectName }) => ({
      id: a.id,
      schoolYearId: a.schoolYearId,
      level: a.level,
      section: a.section,
      courseId: a.courseId,
      subjectId: a.subjectId,
      subjectName,
      kind: a.kind,
      isbn: a.isbn,
      title: a.title,
      authors: a.authors,
      publisher: a.publisher,
      priceCents: a.priceCents,
      required: a.required,
      status: a.status,
      decidedOn: a.decidedOn,
      decisionReference: a.decisionReference,
      decisionDeliberationId: a.decisionDeliberationId,
      cancellation: cancellationOf(a),
    }));
  }

  private async teachesSubject(tx: TenantTransaction, userId: string, subjectId: string) {
    const today = todayInItaly();
    const rows = await tx
      .select({ id: teachings.id })
      .from(teachings)
      .where(
        and(
          eq(teachings.teacherId, userId),
          eq(teachings.subjectId, subjectId),
          or(isNull(teachings.startsOn), lte(teachings.startsOn, today)),
          or(isNull(teachings.endsOn), gte(teachings.endsOn, today)),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  private async adoption(tx: TenantTransaction, id: string) {
    const [row] = await tx.select().from(textbookAdoptions).where(eq(textbookAdoptions.id, id));
    if (!row) throw notFound('adoption_not_found', 'Proposta inesistente.');
    return row;
  }
}
