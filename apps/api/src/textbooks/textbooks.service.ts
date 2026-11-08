import { Injectable } from '@nestjs/common';
import type {
  Adoption,
  CancelRequest,
  CapMotivation,
  ClassBookList,
  CreatedResponse,
  DecideAdoption,
  ProposeAdoption,
  RecordCapMotivation,
  TextbookCapsSettings,
  TextbookCosts,
} from '@registro/contracts';
import {
  classGroups,
  courses,
  subjects,
  type TenantTransaction,
  teachings,
  textbookAdoptions,
  textbookCapMotivations,
} from '@registro/db';
import {
  booksCost,
  capForFormats,
  capOfLevel,
  capVerdict,
  checkAdoptionDecision,
  DEFAULT_FORMAT_REDUCTIONS,
  newId,
  normalizeIsbn,
  textbookCostsCsv,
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
import { textbookCapsOf } from '../school-settings/criteria';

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
        format: input.format,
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
        record: {
          action: 'textbook.propose',
          targetId: id,
          details: { isbn, kind: input.kind, format: input.format },
        },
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
      const { capCents } = capOfClass(caps, cls.level, books);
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
   * its year of course lowered by the format of the books, with the excess and whether the
   * motivated deliberation of the teachers' board covers it: the prospect by year of course and
   * course of study the board needs before deciding (TXB-1, TXT-1).
   */
  costs(ctx: SchoolContext, schoolYearId: string): Promise<TextbookCosts> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const caps = await textbookCapsOf(tx);
      const classes = await tx
        .select({ cls: classGroups, courseName: courses.name })
        .from(classGroups)
        .leftJoin(courses, eq(courses.id, classGroups.courseId))
        .where(eq(classGroups.schoolYearId, schoolYearId))
        .orderBy(asc(classGroups.level), asc(classGroups.section));
      const adoptions = (
        await this.rows(tx, eq(textbookAdoptions.schoolYearId, schoolYearId))
      ).filter((a) => a.status !== 'rejected' && !a.cancellation);
      const motivations = (await this.motivationRows(tx, schoolYearId)).filter(
        (m) => !m.cancellation,
      );
      return classes.map(({ cls, courseName }) => {
        const books = adoptions.filter(
          (b) =>
            b.level === cls.level &&
            b.section === cls.section &&
            (b.courseId === null || b.courseId === cls.courseId),
        );
        const { baseCapCents, capCents, reductionPercent } = capOfClass(caps, cls.level, books);
        const cost = booksCost(books, capCents, caps.tolerancePercent);
        // The deliberation of the course of study wins over the one for the whole year of course.
        const motivation =
          motivations.find((m) => m.level === cls.level && m.courseId === cls.courseId) ??
          motivations.find((m) => m.level === cls.level && m.courseId === null) ??
          null;
        const { verdict, excessCents } = capVerdict({
          totalCents: cost.totalCents,
          capCents,
          tolerancePercent: caps.tolerancePercent,
          motivated: motivation !== null,
        });
        return {
          classGroupId: cls.id,
          level: cls.level,
          section: cls.section,
          courseId: cls.courseId,
          courseName: courseName ?? null,
          totalCents: cost.totalCents,
          capCents,
          baseCapCents,
          reductionPercent,
          excessCents,
          overCap: cost.overCap,
          overTolerance: cost.overTolerance,
          verdict,
          motivationId: motivation?.id ?? null,
          motivationReference: motivation?.reference ?? null,
          unpricedBooks: cost.unpriced,
        };
      });
    });
  }

  /** The prospect as CSV, to attach to the deliberation of the teachers' board. */
  async costsCsv(ctx: SchoolContext, schoolYearId: string): Promise<string> {
    const rows = await this.costs(ctx, schoolYearId);
    return textbookCostsCsv(
      rows.map((r) => ({
        level: r.level,
        courseName: r.courseName ?? null,
        section: r.section,
        totalCents: r.totalCents,
        baseCapCents: r.baseCapCents ?? null,
        reductionPercent: r.reductionPercent ?? 0,
        capCents: r.capCents,
        excessCents: r.excessCents ?? 0,
        verdict: r.verdict ?? 'no_cap',
        motivationReference: r.motivationReference ?? null,
        unpricedBooks: r.unpricedBooks,
      })),
    );
  }

  /** The motivated deliberations of a year, annulled ones included. */
  capMotivations(ctx: SchoolContext, schoolYearId: string): Promise<CapMotivation[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, (tx) => this.motivationRows(tx, schoolYearId));
  }

  /**
   * The presidenza records the motivated deliberation of the teachers' board for a year of
   * course (and course of study): one in force at a time, annulled to be replaced.
   */
  recordCapMotivation(ctx: SchoolContext, input: RecordCapMotivation): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const id = newId('textbookCapMotivation');
    return this.actions.write(ctx, async (tx) => {
      const deliberation = input.deliberationId
        ? await requireAuthorisingDeliberation(tx, input.deliberationId, ['teachers_board'])
        : null;
      const reference = input.reference ?? deliberation?.reference ?? '';
      await tx.insert(textbookCapMotivations).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        level: input.level,
        courseId: input.courseId ?? null,
        motivation: input.motivation,
        reference,
        deliberationId: deliberation?.id ?? null,
        recordedBy: ctx.userId,
      });
      if (deliberation)
        await linkDeliberation(tx, ctx, deliberation.id, 'textbook_cap_motivation', id);
      return {
        result: { id },
        record: {
          action: 'textbook.cap_motivation',
          targetId: id,
          details: { level: input.level, courseId: input.courseId ?? null, reference },
        },
      };
    });
  }

  cancelCapMotivation(
    ctx: SchoolContext,
    id: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(textbookCapMotivations)
        .where(eq(textbookCapMotivations.id, id));
      if (!row) throw notFound('motivation_not_found', 'Delibera motivata inesistente.');
      if (row.cancelledAt)
        throw unprocessable('already_cancelled', 'La delibera motivata è già annullata.');
      await tx
        .update(textbookCapMotivations)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(textbookCapMotivations.id, id));
      return {
        result: { id },
        record: { action: 'textbook.cap_motivation_cancel', targetId: id, details: input },
      };
    });
  }

  private async motivationRows(
    tx: TenantTransaction,
    schoolYearId: string,
  ): Promise<CapMotivation[]> {
    const rows = await tx
      .select()
      .from(textbookCapMotivations)
      .where(eq(textbookCapMotivations.schoolYearId, schoolYearId))
      .orderBy(asc(textbookCapMotivations.level), asc(textbookCapMotivations.createdAt));
    return rows.map((m) => ({
      id: m.id,
      schoolYearId: m.schoolYearId,
      level: m.level,
      courseId: m.courseId,
      motivation: m.motivation,
      reference: m.reference,
      deliberationId: m.deliberationId,
      cancellation: cancellationOf(m),
    }));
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
      format: a.format,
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

/**
 * The cap of a class: the school's cap of its year of course, lowered by the school's reduction
 * when every required book is mixed or digital (DM 781/2013).
 */
function capOfClass(
  caps: TextbookCapsSettings,
  level: number,
  books: readonly { format: Adoption['format']; required: boolean }[],
): { baseCapCents: number | null; capCents: number | null; reductionPercent: number } {
  const baseCapCents = capOfLevel(
    caps.capsCents.map((c) => c ?? 0),
    level,
  );
  const reduced = capForFormats(baseCapCents, books, {
    mixedPercent: caps.mixedReductionPercent ?? DEFAULT_FORMAT_REDUCTIONS.mixedPercent,
    digitalPercent: caps.digitalReductionPercent ?? DEFAULT_FORMAT_REDUCTIONS.digitalPercent,
  });
  return { baseCapCents, ...reduced };
}
