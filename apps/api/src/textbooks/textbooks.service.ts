import { Injectable } from '@nestjs/common';
import type {
  Adoption,
  CancelRequest,
  ClassBookList,
  CreatedResponse,
  DecideAdoption,
  ProposeAdoption,
  SetActivationCode,
  SetDigitalLink,
  StudentBookList,
  TextbookCosts,
} from '@registro/contracts';
import {
  classGroups,
  subjects,
  type TenantTransaction,
  teachings,
  textbookActivationCodes,
  textbookAdoptions,
} from '@registro/db';
import {
  booksCost,
  capOfLevel,
  checkAdoptionDecision,
  newId,
  normalizeActivationCode,
  normalizeDigitalLink,
  normalizeIsbn,
  studentBookList,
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
import { linkDeliberation, requireAuthorisingDeliberation } from '../deliberations/authorising';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { bookListOptionsOf, textbookCapsOf } from '../school-settings/criteria';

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
      const relation = await relationToStudent(tx, ctx, studentId, today);
      const family = relation === 'self' || relation === 'guardian';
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
      const relation = await relationToStudent(tx, ctx, studentId, today);
      if (relation !== 'self' && relation !== 'guardian')
        throw forbidden(
          'activation_code_family_only',
          'Il codice di attivazione lo salvano lo studente o la famiglia.',
        );
      const options = await bookListOptionsOf(tx);
      if (!options.activationCodes)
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

  /** The approved books of a class: its year, level and section, for its course or every course. */
  private async approvedBooks(tx: TenantTransaction, cls: ClassRow): Promise<Adoption[]> {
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
