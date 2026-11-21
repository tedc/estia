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
  SetActivationCode,
  SetDigitalLink,
  StudentBookList,
  TextbookCapsSettings,
  TextbookCosts,
} from '@registro/contracts';
import {
  classGroups,
  courses,
  schools,
  schoolYears,
  students,
  subjects,
  type TenantTransaction,
  teachings,
  textbookActivationCodes,
  textbookAdoptions,
  textbookCapMotivations,
} from '@registro/db';
import {
  adoptionsCsv,
  booksCost,
  capForFormats,
  capOfLevel,
  capVerdict,
  checkAdoptionDecision,
  DEFAULT_FORMAT_REDUCTIONS,
  newId,
  normalizeActivationCode,
  normalizeDigitalLink,
  normalizeIsbn,
  studentBookList,
  textbookCostsCsv,
} from '@registro/domain';
import { and, asc, eq, gte, isNull, lte, or } from 'drizzle-orm';
import {
  classOfStudent,
  hasAnyRole,
  isAdmin,
  PRESIDENZA_ROLES,
  relationToStudent,
  requireAnyRole,
  requireClassReadAccess,
  STAFF_ROLES,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { guardianMayAct } from '../common/guardians';
import { linkDeliberation, requireAuthorisingDeliberation } from '../deliberations/authorising';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import {
  bookListOptionsOf,
  textbookCapsOf,
  textbookPublicationOf,
} from '../school-settings/criteria';
import { publishableAdoptions } from './publication';

type ClassRow = typeof classGroups.$inferSelect;

const invalidLink = () =>
  badRequest(
    'invalid_digital_link',
    'Il collegamento deve essere un indirizzo https:// completo, per esempio https://editore.it/libro.',
  );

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
      const digitalUrl =
        input.digitalUrl === undefined ? null : normalizeDigitalLink(input.digitalUrl);
      if (input.digitalUrl !== undefined && !digitalUrl) throw invalidLink();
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
        digitalUrl,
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

  /**
   * The link to the digital version or the platform of the publisher: set by who proposed the
   * book, a teacher of the subject or the office, also after the decision (TXT-2).
   */
  setDigitalLink(ctx: SchoolContext, id: string, input: SetDigitalLink): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const row = await this.adoption(tx, id);
      if (
        !isAdmin(ctx) &&
        row.proposedBy !== ctx.userId &&
        !(await this.teachesSubject(tx, ctx.userId, row.subjectId))
      )
        throw forbidden(
          'not_your_subject',
          'Il collegamento lo mette chi insegna la materia, o la segreteria.',
        );
      if (row.cancelledAt)
        throw unprocessable('adoption_withdrawn', 'La proposta è stata ritirata.');
      if (row.status === 'rejected')
        throw unprocessable('adoption_rejected', 'Il libro non è stato adottato.');
      const digitalUrl = input.digitalUrl === null ? null : normalizeDigitalLink(input.digitalUrl);
      if (input.digitalUrl !== null && !digitalUrl) throw invalidLink();
      await tx.update(textbookAdoptions).set({ digitalUrl }).where(eq(textbookAdoptions.id, id));
      return {
        result: { id },
        record: { action: 'textbook.digital_link', targetId: id, details: { digitalUrl } },
      };
    });
  }

  /**
   * The books of a student's class (TXT-2). The student and the family see them as the school
   * shows them, with the activation codes they kept; the staff who may see the student see every
   * book of the list and never the codes.
   */
  forStudent(ctx: SchoolContext, studentId: string): Promise<StudentBookList> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      // Access first (staff who may see the student, the student, the family); then whether the
      // person is the family, also when they hold a staff role too (a teacher who is a parent).
      await relationToStudent(tx, ctx, studentId, today);
      const family = await this.isFamilyOf(tx, ctx, studentId, today);
      const options = await bookListOptionsOf(tx);
      const cls = await this.classOf(tx, studentId, today);
      const books = cls ? await this.approvedBooks(tx, cls) : [];
      const codes = new Map<string, string>();
      if (family && options.activationCodes && books.length > 0) {
        const rows = await tx
          .select({
            adoptionId: textbookActivationCodes.adoptionId,
            code: textbookActivationCodes.code,
          })
          .from(textbookActivationCodes)
          .where(eq(textbookActivationCodes.studentId, studentId));
        for (const r of rows) codes.set(r.adoptionId, r.code);
      }
      const list = studentBookList(
        books,
        codes,
        family ? options : { familiesSeeRecommended: true, activationCodes: false },
      );
      return {
        studentId,
        classGroupId: cls?.id ?? null,
        books: list.books,
        totalCents: list.totalCents,
        recommendedTotalCents: list.recommendedTotalCents,
        unpricedBooks: list.unpriced,
        canSaveCodes: family && options.activationCodes,
      };
    });
  }

  /**
   * The activation code of a book of the student's class, kept by the student or the family:
   * `null` removes it. Audit without the code: it is theirs.
   */
  setActivationCode(
    ctx: SchoolContext,
    studentId: string,
    adoptionId: string,
    input: SetActivationCode,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const today = todayInItaly();
      if (!(await this.isFamilyOf(tx, ctx, studentId, today)))
        throw forbidden(
          'activation_code_family_only',
          'Il codice di attivazione lo salvano lo studente o la famiglia.',
        );
      // With the codes turned off nobody saves a new one, but who kept one may still remove it.
      const options = await bookListOptionsOf(tx);
      if (!options.activationCodes && input.code !== null)
        throw forbidden(
          'activation_codes_off',
          'La scuola non tiene i codici di attivazione nel registro.',
        );
      const cls = await this.classOf(tx, studentId, today);
      const book = cls
        ? (await this.approvedBooks(tx, cls)).find((b) => b.id === adoptionId)
        : null;
      if (!book) throw notFound('book_not_in_list', 'Il libro non è tra quelli della classe.');
      const code = input.code === null ? null : normalizeActivationCode(input.code);
      if (input.code !== null && !code)
        throw badRequest(
          'invalid_activation_code',
          'Il codice di attivazione ha caratteri non validi o è troppo lungo.',
        );
      const where = and(
        eq(textbookActivationCodes.studentId, studentId),
        eq(textbookActivationCodes.adoptionId, adoptionId),
      );
      if (code === null) {
        await tx.delete(textbookActivationCodes).where(where);
      } else {
        await tx
          .insert(textbookActivationCodes)
          .values({
            id: newId('textbookActivationCode'),
            schoolId: ctx.schoolId,
            studentId,
            adoptionId,
            code,
            savedBy: ctx.userId,
          })
          .onConflictDoUpdate({
            target: [textbookActivationCodes.studentId, textbookActivationCodes.adoptionId],
            set: { code, savedBy: ctx.userId, updatedAt: new Date() },
          });
      }
      return {
        result: { id: adoptionId },
        record: {
          action:
            code === null ? 'textbook.activation_code_remove' : 'textbook.activation_code_save',
          targetId: adoptionId,
          details: { studentId },
        },
      };
    });
  }

  /** The approved book list of a class, for the class and its families, with the cost. */
  forClass(ctx: SchoolContext, classGroupId: string): Promise<ClassBookList> {
    return this.actions.read(ctx, async (tx) => {
      await requireClassReadAccess(tx, ctx, classGroupId, todayInItaly());
      const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId));
      if (!cls) throw notFound('class_not_found', 'Classe inesistente.');
      const approved = await this.approvedBooks(tx, cls);
      // Students and families see the list as the school shows it (TXT-2); the cost against the
      // cap is always of the required books.
      const options = await bookListOptionsOf(tx);
      const books =
        hasAnyRole(ctx, STAFF_ROLES) || options.familiesSeeRecommended
          ? approved
          : approved.filter((b) => b.required);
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
      // A section of the infanzia has no year of course and no books to adopt (ORD-26).
      return classes.flatMap(({ cls: row, courseName }) => {
        if (row.level === null) return [];
        const cls = { ...row, level: row.level };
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
        const entry = {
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
        return [entry];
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
      // Two annulments at once both pass the check above: the second changes no row (SEC-15).
      const done = await tx
        .update(textbookCapMotivations)
        .set(cancellationBy(ctx, input.reason))
        .where(and(eq(textbookCapMotivations.id, id), isNull(textbookCapMotivations.cancelledAt)))
        .returning({ id: textbookCapMotivations.id });
      if (done.length === 0)
        throw unprocessable('already_cancelled', 'La delibera motivata è già annullata.');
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

  /**
   * Whether the person is the student or a guardian who may act for them, whatever other roles
   * they hold: `relationToStudent` answers `admin` or `teacher` first, so it cannot tell.
   */
  private async isFamilyOf(
    tx: TenantTransaction,
    ctx: SchoolContext,
    studentId: string,
    today: string,
  ): Promise<boolean> {
    if (
      hasAnyRole(ctx, ['guardian']) &&
      (await guardianMayAct(tx, ctx.userId, studentId, 'record', today))
    )
      return true;
    if (!hasAnyRole(ctx, ['student'])) return false;
    const rows = await tx
      .select({ id: students.id })
      .from(students)
      .where(and(eq(students.id, studentId), eq(students.userId, ctx.userId)))
      .limit(1);
    return rows.length > 0;
  }

  /** The approved books of a class: its year, level and section, for its course or every course. */
  private async approvedBooks(tx: TenantTransaction, cls: ClassRow): Promise<Adoption[]> {
    // A section of the infanzia has no year of course and no adopted books (ORD-26).
    if (cls.level === null) return [];
    return (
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
  }

  private async classOf(
    tx: TenantTransaction,
    studentId: string,
    today: string,
  ): Promise<ClassRow | null> {
    const classGroupId = await classOfStudent(tx, studentId, today);
    if (!classGroupId) return null;
    const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId));
    return cls ?? null;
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
      digitalUrl: a.digitalUrl,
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
  level: number | null,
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
