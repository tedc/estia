import { Injectable } from '@nestjs/common';
import type {
  ConvocationAnswer,
  ConvocationAnswerResult,
  ConvokeRequest,
  ConvokeResult,
  CreatedResponse,
  CreateHiringPost,
  HiringImportPreview,
  HiringImportRequest,
  HiringImportResult,
  HiringPost,
  HiringRanking,
  HiringRankingEntry,
} from '@registro/contracts';
import {
  campuses,
  classGroups,
  hiringConvocations,
  hiringPostClasses,
  hiringPosts,
  hiringRankingEntries,
  memberships,
  notificationOutbox,
  protocolEntries,
  schoolYears,
  staffContracts,
  subjects,
  type TenantTransaction,
  teachings,
} from '@registro/db';
import {
  checkConvocationAnswer,
  checkHiringPost,
  convocationDeadline,
  convocationState,
  csvRecords,
  HIRING_RANKING_COLUMNS,
  type HiringAnswer,
  type HiringRole,
  hiringContractOf,
  newId,
  nextCandidates,
  normalizeRanking,
  protocolSignature,
  readRankingFile,
} from '@registro/domain';
import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import { hasCapability } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../common/api-errors';
import { PeopleService } from '../people/people.service';
import { registerProtocolEntry } from '../protocol/register';
import { titolarioClass } from '../protocol/titolario';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { hiringRulesOf } from '../school-settings/criteria';
import { fileForStaff } from '../staff-records/personal-file';

/** Titolario: VII.1 «Organici, graduatorie e reclutamento», where the contracts are filed. */
const HIRING_CLASS = 'VII.1';
const REPLACED = 'Sostituita da una nuova importazione della graduatoria';

const POST_PROBLEMS = {
  dates_out_of_order: 'La fine viene prima dell’inizio.',
  weekly_minutes_out_of_range: 'Le ore settimanali vanno da 1 a 50.',
} as const;
const ANSWER_PROBLEMS = {
  already_answered: 'La risposta è già registrata.',
  convocation_withdrawn: 'La convocazione è ritirata.',
  post_closed: 'Il posto è annullato.',
  post_filled: 'Il posto è già stato accettato da un altro aspirante.',
  deadline_passed: 'La scadenza per rispondere è passata: convoca di nuovo o il prossimo.',
} as const;

/**
 * Graduatorie d'istituto and convocations of substitutes (PERS-9). The office of the personnel
 * imports the rankings with a preview, opens a post, convokes the first aspirants in order (the
 * school's rules: how many, how long to answer, who is skipped), records the answers; an
 * acceptance creates the account with the invitation, the contract in the personal file, its
 * protocol entry and the cattedra. Every step is in audit_log.
 */
@Injectable()
export class StaffHiringService {
  constructor(
    private readonly actions: SchoolActions,
    private readonly people: PeopleService,
  ) {}

  preview(ctx: SchoolContext, input: HiringImportRequest): Promise<HiringImportPreview> {
    requireOffice(ctx);
    return this.actions.read(ctx, (tx) => this.check(tx, input));
  }

  /** All or nothing: a file with one wrong line imports nothing. */
  async import(ctx: SchoolContext, input: HiringImportRequest): Promise<HiringImportResult> {
    requireOffice(ctx);
    return this.actions.write(ctx, async (tx) => {
      const preview = await this.check(tx, input);
      if (preview.missingColumns.length || preview.errors.length || preview.valid === 0)
        throw unprocessable('import_has_errors', 'Ci sono righe con errori: correggile e riprova.');
      const { rows } = readRankingFile(csvRecords(input.csv).records);
      const rankings = preview.rankings.map((r) => r.ranking);
      // Old entries of the rankings in the file are cancelled first: their places become free.
      const replaced = await tx
        .update(hiringRankingEntries)
        .set(cancellationBy(ctx, REPLACED))
        .where(
          and(
            inArray(hiringRankingEntries.ranking, rankings),
            isNull(hiringRankingEntries.cancelledAt),
          ),
        )
        .returning({ id: hiringRankingEntries.id });
      await tx.insert(hiringRankingEntries).values(
        rows.map((r) => ({
          id: newId('hiringRankingEntry'),
          schoolId: ctx.schoolId,
          ranking: r.ranking,
          band: r.band,
          position: r.position,
          score: r.score === null ? null : r.score.toFixed(2),
          familyName: r.familyName,
          givenName: r.givenName,
          taxCode: r.taxCode,
          email: r.email,
          importedBy: ctx.userId,
        })),
      );
      return {
        result: { created: rows.length, replaced: replaced.length, rankings },
        record: {
          action: 'hiring_ranking.import',
          targetId: null,
          details: { rankings, created: rows.length, replaced: replaced.length },
        },
      };
    });
  }

  rankings(ctx: SchoolContext): Promise<HiringRanking[]> {
    requireOffice(ctx);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({
          ranking: hiringRankingEntries.ranking,
          entries: sql<number>`count(*)::int`,
          importedAt: sql<Date>`max(${hiringRankingEntries.createdAt})`,
        })
        .from(hiringRankingEntries)
        .where(isNull(hiringRankingEntries.cancelledAt))
        .groupBy(hiringRankingEntries.ranking)
        .orderBy(asc(hiringRankingEntries.ranking));
      return rows.map((r) => ({
        ranking: r.ranking,
        entries: Number(r.entries),
        importedAt: new Date(r.importedAt).toISOString(),
      }));
    });
  }

  entries(ctx: SchoolContext, ranking: string): Promise<HiringRankingEntry[]> {
    requireOffice(ctx);
    const code = normalizeRanking(ranking);
    if (!code) throw badRequest('invalid_ranking', 'Graduatoria non valida.');
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(hiringRankingEntries)
        .where(
          and(eq(hiringRankingEntries.ranking, code), isNull(hiringRankingEntries.cancelledAt)),
        )
        .orderBy(asc(hiringRankingEntries.band), asc(hiringRankingEntries.position));
      return rows.map(entryOf);
    });
  }

  createPost(ctx: SchoolContext, input: CreateHiringPost): Promise<CreatedResponse> {
    requireOffice(ctx);
    const ranking = normalizeRanking(input.ranking);
    if (!ranking) throw badRequest('invalid_ranking', 'Graduatoria non valida.');
    const check = checkHiringPost(input);
    if (!check.ok) throw badRequest(check.reason, POST_PROBLEMS[check.reason]);
    const classes = input.classes ?? [];
    if (classes.length && input.role !== 'teacher')
      throw badRequest('classes_for_teachers', 'Le classi si indicano per un posto di docente.');
    const id = newId('hiringPost');
    return this.actions.write(ctx, async (tx) => {
      const [any] = await tx
        .select({ id: hiringRankingEntries.id })
        .from(hiringRankingEntries)
        .where(
          and(eq(hiringRankingEntries.ranking, ranking), isNull(hiringRankingEntries.cancelledAt)),
        )
        .limit(1);
      if (!any)
        throw unprocessable(
          'ranking_empty',
          `La graduatoria ${ranking} non c’è: importala prima di aprire il posto.`,
        );
      if (input.campusId) {
        const [campus] = await tx
          .select({ id: campuses.id })
          .from(campuses)
          .where(eq(campuses.id, input.campusId));
        if (!campus) throw notFound('campus_not_found', 'Plesso inesistente.');
      }
      if (classes.length) {
        const groups = await tx
          .select({ id: classGroups.id })
          .from(classGroups)
          .where(inArray(classGroups.id, [...new Set(classes.map((c) => c.classGroupId))]));
        const found = await tx
          .select({ id: subjects.id })
          .from(subjects)
          .where(inArray(subjects.id, [...new Set(classes.map((c) => c.subjectId))]));
        if (
          groups.length !== new Set(classes.map((c) => c.classGroupId)).size ||
          found.length !== new Set(classes.map((c) => c.subjectId)).size
        )
          throw notFound('class_or_subject_not_found', 'Una classe o una materia non esiste.');
      }
      await tx.insert(hiringPosts).values({
        id,
        schoolId: ctx.schoolId,
        ranking,
        role: input.role,
        employmentKind: input.employmentKind ?? 'short_term',
        weeklyMinutes: input.weeklyMinutes,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        reason: input.reason,
        campusId: input.campusId ?? null,
        createdBy: ctx.userId,
      });
      const unique = [
        ...new Map(classes.map((c) => [`${c.classGroupId}|${c.subjectId}`, c])).values(),
      ];
      if (unique.length)
        await tx.insert(hiringPostClasses).values(
          unique.map((c) => ({
            id: newId('hiringPostClass'),
            schoolId: ctx.schoolId,
            postId: id,
            classGroupId: c.classGroupId,
            subjectId: c.subjectId,
          })),
        );
      return {
        result: { id },
        record: {
          action: 'hiring_post.create',
          targetId: id,
          details: { ranking, role: input.role, startsOn: input.startsOn, endsOn: input.endsOn },
        },
      };
    });
  }

  /** The posts, the newest first, with their convocations. */
  posts(ctx: SchoolContext): Promise<HiringPost[]> {
    requireOffice(ctx);
    return this.actions.read(ctx, async (tx) => {
      const posts = await tx.select().from(hiringPosts).orderBy(desc(hiringPosts.createdAt));
      if (posts.length === 0) return [];
      const ids = posts.map((p) => p.id);
      const classes = await tx
        .select()
        .from(hiringPostClasses)
        .where(inArray(hiringPostClasses.postId, ids));
      const convocations = await tx
        .select({ c: hiringConvocations, e: hiringRankingEntries, p: protocolEntries })
        .from(hiringConvocations)
        .innerJoin(hiringRankingEntries, eq(hiringRankingEntries.id, hiringConvocations.entryId))
        .leftJoin(protocolEntries, eq(protocolEntries.id, hiringConvocations.protocolEntryId))
        .where(inArray(hiringConvocations.postId, ids))
        .orderBy(
          asc(hiringConvocations.createdAt),
          asc(hiringRankingEntries.band),
          asc(hiringRankingEntries.position),
        );
      const now = new Date();
      return posts.map((p) => {
        const mine = convocations.filter(({ c }) => c.postId === p.id);
        const filled = mine.some(({ c }) => c.answer === 'accepted');
        return {
          id: p.id,
          ranking: p.ranking,
          role: p.role as HiringRole,
          employmentKind: p.employmentKind,
          weeklyMinutes: p.weeklyMinutes,
          startsOn: p.startsOn,
          endsOn: p.endsOn,
          reason: p.reason,
          campusId: p.campusId,
          classes: classes
            .filter((c) => c.postId === p.id)
            .map((c) => ({ classGroupId: c.classGroupId, subjectId: c.subjectId })),
          status: p.cancelledAt ? 'cancelled' : filled ? 'filled' : 'open',
          createdAt: p.createdAt.toISOString(),
          cancellationReason: p.cancellationReason,
          convocations: mine.map(({ c, e, p: entry }) => ({
            id: c.id,
            entryId: e.id,
            displayName: `${e.givenName} ${e.familyName}`,
            band: e.band,
            position: e.position,
            email: e.email,
            convokedAt: c.createdAt.toISOString(),
            respondBy: c.respondBy.toISOString(),
            state: stateOf(c, now),
            mail: c.mailStatus as 'pending' | 'sent' | 'failed',
            answeredAt: c.answeredAt?.toISOString() ?? null,
            answerNote: c.answerNote,
            userId: c.userId,
            contractId: c.contractId,
            protocolSignature: entry ? protocolSignature(entry.number, entry.year) : null,
          })),
        };
      });
    });
  }

  cancelPost(ctx: SchoolContext, id: string, reason: string): Promise<CreatedResponse> {
    requireOffice(ctx);
    return this.actions.write(ctx, async (tx) => {
      const post = await lockedPost(tx, id);
      if (post.cancelledAt) throw unprocessable('already_cancelled', 'Il posto è già annullato.');
      if (await isFilled(tx, id))
        throw unprocessable(
          'post_filled',
          'Il posto è stato accettato: si annulla il contratto dal fascicolo.',
        );
      await tx.update(hiringPosts).set(cancellationBy(ctx, reason)).where(eq(hiringPosts.id, id));
      // The convocations still without an answer go with it: their e-mails are not sent.
      const withdrawn = await tx
        .update(hiringConvocations)
        .set(cancellationBy(ctx, `Posto annullato: ${reason}`))
        .where(
          and(
            eq(hiringConvocations.postId, id),
            isNull(hiringConvocations.answer),
            isNull(hiringConvocations.cancelledAt),
          ),
        )
        .returning({ id: hiringConvocations.id });
      return {
        result: { id },
        record: {
          action: 'hiring_post.cancel',
          targetId: id,
          details: { reason, withdrawn: withdrawn.map((w) => w.id) },
        },
      };
    });
  }

  /**
   * Convokes the next aspirants of the post's ranking, in order, by the school's rules; the
   * worker sends each one an e-mail with the deadline.
   */
  convoke(ctx: SchoolContext, postId: string, input: ConvokeRequest): Promise<ConvokeResult> {
    requireOffice(ctx);
    return this.actions.write(ctx, async (tx) => {
      const post = await lockedPost(tx, postId);
      if (post.cancelledAt) throw unprocessable('post_closed', ANSWER_PROBLEMS.post_closed);
      if (await isFilled(tx, postId))
        throw unprocessable('post_filled', ANSWER_PROBLEMS.post_filled);
      const rules = await hiringRulesOf(tx);
      const entries = await tx
        .select()
        .from(hiringRankingEntries)
        .where(
          and(
            eq(hiringRankingEntries.ranking, post.ranking),
            isNull(hiringRankingEntries.cancelledAt),
          ),
        );
      // By tax code: a re-imported ranking has new entries for the same people.
      const convoked = await tx
        .select({ taxCode: hiringRankingEntries.taxCode })
        .from(hiringConvocations)
        .innerJoin(hiringRankingEntries, eq(hiringRankingEntries.id, hiringConvocations.entryId))
        .where(eq(hiringConvocations.postId, postId));
      // «This school year»: the year the post starts in; without one, the posts of the last year.
      const [year] = await tx
        .select()
        .from(schoolYears)
        .where(
          and(lte(schoolYears.startsOn, post.startsOn), gte(schoolYears.endsOn, post.startsOn)),
        );
      const yearFrom =
        year?.startsOn ?? `${Number(post.startsOn.slice(0, 4)) - 1}${post.startsOn.slice(4)}`;
      const yearTo = year?.endsOn ?? post.startsOn;
      const refused = await tx
        .select({ taxCode: hiringRankingEntries.taxCode })
        .from(hiringConvocations)
        .innerJoin(hiringRankingEntries, eq(hiringRankingEntries.id, hiringConvocations.entryId))
        .innerJoin(hiringPosts, eq(hiringPosts.id, hiringConvocations.postId))
        .where(
          and(
            eq(hiringConvocations.answer, 'refused'),
            eq(hiringPosts.ranking, post.ranking),
            gte(hiringPosts.startsOn, yearFrom),
            lte(hiringPosts.startsOn, yearTo),
          ),
        );
      const employed = await tx
        .select({ taxCode: hiringRankingEntries.taxCode })
        .from(hiringConvocations)
        .innerJoin(hiringRankingEntries, eq(hiringRankingEntries.id, hiringConvocations.entryId))
        .innerJoin(hiringPosts, eq(hiringPosts.id, hiringConvocations.postId))
        .where(
          and(
            eq(hiringConvocations.answer, 'accepted'),
            isNull(hiringPosts.cancelledAt),
            lte(hiringPosts.startsOn, post.endsOn),
            gte(hiringPosts.endsOn, post.startsOn),
          ),
        );
      const next = nextCandidates(
        entries,
        {
          convoked: new Set(convoked.map((c) => c.taxCode)),
          refused: new Set(refused.map((r) => r.taxCode)),
          employed: new Set(employed.map((r) => r.taxCode)),
        },
        rules,
        input.count ?? rules.convokeCount,
      );
      if (next.length === 0)
        throw unprocessable(
          'no_candidates',
          'In questa graduatoria non c’è nessun altro aspirante da convocare.',
        );
      const respondBy = convocationDeadline(new Date(), rules.responseHours);
      const ids = next.map(() => newId('hiringConvocation'));
      await tx.insert(hiringConvocations).values(
        next.map((e, i) => ({
          id: ids[i] as string,
          schoolId: ctx.schoolId,
          postId,
          entryId: e.id,
          respondBy,
          convokedBy: ctx.userId,
        })),
      );
      return {
        result: { ids, respondBy: respondBy.toISOString() },
        record: {
          action: 'hiring.convoke',
          targetId: postId,
          details: { convocations: ids, entries: next.map((e) => e.id), respondBy },
        },
      };
    });
  }

  /** Withdraws a convocation not answered yet (a mistake, a wrong address). */
  withdraw(ctx: SchoolContext, id: string, reason: string): Promise<CreatedResponse> {
    requireOffice(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [found] = await tx
        .select({ postId: hiringConvocations.postId })
        .from(hiringConvocations)
        .where(eq(hiringConvocations.id, id));
      if (!found) throw notFound('convocation_not_found', 'Convocazione inesistente.');
      // Under the lock of the post, read again: an acceptance at the same time is never withdrawn.
      await lockedPost(tx, found.postId);
      const [row] = await tx.select().from(hiringConvocations).where(eq(hiringConvocations.id, id));
      if (!row) throw notFound('convocation_not_found', 'Convocazione inesistente.');
      if (row.cancelledAt)
        throw unprocessable('already_cancelled', 'La convocazione è già ritirata.');
      if (row.answer)
        throw unprocessable('already_answered', 'La convocazione ha già una risposta.');
      await tx
        .update(hiringConvocations)
        .set(cancellationBy(ctx, reason))
        .where(eq(hiringConvocations.id, id));
      return {
        result: { id },
        record: { action: 'hiring.withdraw', targetId: id, details: { reason } },
      };
    });
  }

  /**
   * Records the answer of an aspirant. An acceptance hires: the account (found by e-mail or
   * created) with the role of the post from its first day to its last, the invitation to choose a
   * password when there is none, the contract in the personal file, its protocol entry (reserved
   * to the person, filed in their fascicolo when open), the cattedra.
   */
  async answer(
    ctx: SchoolContext,
    id: string,
    input: ConvocationAnswer,
  ): Promise<ConvocationAnswerResult> {
    requireOffice(ctx);
    const loaded = await this.actions.read(ctx, (tx) => this.answerable(tx, id, input.answer));
    let userId: string | null = null;
    let invited = false;
    if (input.answer === 'accepted') {
      userId = await this.people.prepareHiredMember(ctx, {
        email: loaded.entry.email,
        displayName: `${loaded.entry.givenName} ${loaded.entry.familyName}`,
        taxCode: loaded.entry.taxCode,
        role: loaded.post.role as HiringRole,
      });
      invited = !(await this.people.hasPassword(userId));
    }
    return this.actions.write<ConvocationAnswerResult>(ctx, async (tx) => {
      // Checked again under the lock of the post: two acceptances never both pass.
      const { post, entry } = await this.answerable(tx, id, input.answer);
      const answered = {
        answer: input.answer as HiringAnswer,
        answeredAt: new Date(),
        answeredBy: ctx.userId,
        answerNote: input.note || null,
      };
      if (input.answer === 'refused' || !userId) {
        await tx.update(hiringConvocations).set(answered).where(eq(hiringConvocations.id, id));
        return {
          result: {
            id,
            userId: null,
            contractId: null,
            protocolSignature: null,
            invited: false,
            teachings: 0,
          },
          record: { action: 'hiring.refuse', targetId: id, details: { postId: post.id } },
        };
      }
      const hired = userId;
      const role = post.role as HiringRole;
      const [member] = await tx
        .select({
          id: memberships.id,
          startsOn: memberships.startsOn,
          endsOn: memberships.endsOn,
        })
        .from(memberships)
        .where(and(eq(memberships.userId, hired), eq(memberships.role, role)))
        .limit(1);
      // A substitute coming back: the role they already have is widened to cover the new post,
      // or they could not sign in for it (null stays open-ended).
      let membershipDates: Record<string, unknown> | null = null;
      if (member) {
        const startsOn =
          member.startsOn === null || member.startsOn <= post.startsOn
            ? member.startsOn
            : post.startsOn;
        const endsOn =
          member.endsOn === null || member.endsOn >= post.endsOn ? member.endsOn : post.endsOn;
        if (startsOn !== member.startsOn || endsOn !== member.endsOn) {
          await tx
            .update(memberships)
            .set({ startsOn, endsOn })
            .where(eq(memberships.id, member.id));
          membershipDates = {
            from: { startsOn: member.startsOn, endsOn: member.endsOn },
            to: { startsOn, endsOn },
          };
        }
      } else
        await tx.insert(memberships).values({
          id: newId('membership'),
          schoolId: ctx.schoolId,
          userId: hired,
          role,
          startsOn: post.startsOn,
          endsOn: post.endsOn,
          campusId: post.campusId,
        });
      if (invited)
        await tx.insert(notificationOutbox).values({
          id: newId('notification'),
          schoolId: ctx.schoolId,
          userId: hired,
          kind: 'invitation',
          channel: 'email',
          targetId: hired,
          mode: 'immediate',
        });
      const contractId = newId('staffContract');
      const { qualification, competitionClass } = hiringContractOf({ role, ranking: post.ranking });
      await tx.insert(staffContracts).values({
        id: contractId,
        schoolId: ctx.schoolId,
        userId: hired,
        validFrom: post.startsOn,
        serviceStartOn: post.startsOn,
        weeklyMinutes: post.weeklyMinutes,
        qualification,
        employmentKind: post.employmentKind,
        competitionClass,
        campusId: post.campusId,
        serviceEndOn: post.endsOn,
        endReason: 'Termine della supplenza',
        recordedBy: ctx.userId,
      });
      const displayName = `${entry.givenName} ${entry.familyName}`;
      const protocol = await registerProtocolEntry(tx, ctx, {
        direction: 'outgoing',
        correspondent: displayName,
        subject: `Contratto di supplenza dalla graduatoria d’istituto ${post.ranking}, dal ${post.startsOn} al ${post.endsOn}`,
        classId: await titolarioClass(
          tx,
          ctx,
          HIRING_CLASS,
          'Organici, graduatorie e reclutamento',
        ),
        reserved: true,
        reservedFor: [hired],
      });
      await fileForStaff(tx, ctx, hired, protocol.id);
      const lines = await tx
        .select({ c: hiringPostClasses, yearId: classGroups.schoolYearId })
        .from(hiringPostClasses)
        .innerJoin(classGroups, eq(classGroups.id, hiringPostClasses.classGroupId))
        .where(eq(hiringPostClasses.postId, post.id));
      const teachingIds: string[] = [];
      for (const { c, yearId } of lines) {
        const teachingId = newId('teaching');
        teachingIds.push(teachingId);
        await tx.insert(teachings).values({
          id: teachingId,
          schoolId: ctx.schoolId,
          schoolYearId: yearId,
          teacherId: hired,
          classGroupId: c.classGroupId,
          subjectId: c.subjectId,
          startsOn: post.startsOn,
          endsOn: post.endsOn,
        });
      }
      await tx
        .update(hiringConvocations)
        .set({ ...answered, userId: hired, contractId, protocolEntryId: protocol.id })
        .where(eq(hiringConvocations.id, id));
      return {
        result: {
          id,
          userId: hired,
          contractId,
          protocolSignature: protocol.signature,
          invited,
          teachings: teachingIds.length,
        },
        record: {
          action: 'hiring.accept',
          targetId: id,
          details: {
            postId: post.id,
            userId: hired,
            contractId,
            protocol: protocol.signature,
            teachings: teachingIds,
            invited,
            ...(membershipDates ? { membership: membershipDates } : {}),
          },
        },
      };
    });
  }

  private async answerable(tx: TenantTransaction, id: string, answer: HiringAnswer) {
    const [row] = await tx
      .select({ c: hiringConvocations, entry: hiringRankingEntries })
      .from(hiringConvocations)
      .innerJoin(hiringRankingEntries, eq(hiringRankingEntries.id, hiringConvocations.entryId))
      .where(eq(hiringConvocations.id, id));
    if (!row) throw notFound('convocation_not_found', 'Convocazione inesistente.');
    const post = await lockedPost(tx, row.c.postId);
    const check = checkConvocationAnswer({
      state: stateOf(row.c, new Date()),
      answer,
      postCancelled: post.cancelledAt !== null,
      postFilled: await isFilled(tx, post.id),
    });
    if (!check.ok)
      throw (check.reason === 'already_answered' ? conflict : unprocessable)(
        check.reason,
        ANSWER_PROBLEMS[check.reason],
      );
    return { convocation: row.c, entry: row.entry, post };
  }

  private async check(tx: TenantTransaction, input: HiringImportRequest) {
    const { header, records } = csvRecords(input.csv);
    const missing = HIRING_RANKING_COLUMNS.filter((c) => !header.includes(c));
    const { rows, errors } = missing.length ? { rows: [], errors: [] } : readRankingFile(records);
    const counts = new Map<string, number>();
    for (const r of rows) counts.set(r.ranking, (counts.get(r.ranking) ?? 0) + 1);
    const codes = [...counts.keys()].sort();
    const current = codes.length
      ? await tx
          .select({ ranking: hiringRankingEntries.ranking, n: sql<number>`count(*)::int` })
          .from(hiringRankingEntries)
          .where(
            and(
              inArray(hiringRankingEntries.ranking, codes),
              isNull(hiringRankingEntries.cancelledAt),
            ),
          )
          .groupBy(hiringRankingEntries.ranking)
      : [];
    return {
      missingColumns: missing,
      rows: records.length,
      valid: rows.length,
      errors,
      rankings: codes.map((ranking) => ({
        ranking,
        entries: counts.get(ranking) ?? 0,
        replaces: Number(current.find((c) => c.ranking === ranking)?.n ?? 0),
      })),
    };
  }
}

function requireOffice(ctx: SchoolContext) {
  if (!hasCapability(ctx, 'staff.admin'))
    throw forbidden('role_required', 'Le convocazioni le tiene la segreteria del personale.');
}

function entryOf(e: typeof hiringRankingEntries.$inferSelect): HiringRankingEntry {
  return {
    id: e.id,
    ranking: e.ranking,
    band: e.band,
    position: e.position,
    score: e.score === null ? null : Number(e.score),
    familyName: e.familyName,
    givenName: e.givenName,
    taxCode: e.taxCode,
    email: e.email,
  };
}

function stateOf(c: typeof hiringConvocations.$inferSelect, now: Date) {
  return convocationState(
    { answer: c.answer as HiringAnswer | null, respondBy: c.respondBy, cancelledAt: c.cancelledAt },
    now,
  );
}

/** The post, read under a lock of its own: convocations and answers of a post go one at a time. */
async function lockedPost(tx: TenantTransaction, id: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`hiring_post:${id}`}))`);
  const [post] = await tx.select().from(hiringPosts).where(eq(hiringPosts.id, id));
  if (!post) throw notFound('post_not_found', 'Posto inesistente.');
  return post;
}

async function isFilled(tx: TenantTransaction, postId: string): Promise<boolean> {
  const [row] = await tx
    .select({ id: hiringConvocations.id })
    .from(hiringConvocations)
    .where(and(eq(hiringConvocations.postId, postId), eq(hiringConvocations.answer, 'accepted')))
    .limit(1);
  return Boolean(row);
}
