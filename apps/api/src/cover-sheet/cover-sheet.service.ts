import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type {
  CoverSheet,
  CoverSheetLink,
  CreatedResponse,
  MarkSupervision,
  RotatedCoverSheetLink,
} from '@registro/contracts';
import {
  auditLog,
  campuses,
  classGroups,
  coverSheetLinks,
  coverSupervisions,
  type Database,
  memberships,
  resources,
  schools,
  type TenantTransaction,
  timetableEntries,
  users,
} from '@registro/db';
import {
  type BellTime,
  type CoverSheetAccess,
  type CoverSheetPolicy,
  coverSheetAccess,
  entriesOn,
  formatClock,
  looksLikeSheetCode,
  newId,
  parseClock,
  qrEncode,
  qrRows,
  type SupervisionRefusal,
  sheetCampus,
  sheetHourWhen,
  supervisionRefusal,
} from '@registro/domain';
import { and, eq, gte, inArray, isNull, lte, max, or } from 'drizzle-orm';
import { publicSchool } from '../albo/public.service';
import {
  clockInItaly,
  hasAnyRole,
  PRESIDENZA_ROLES,
  requireAnyRole,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { conflict, forbidden, notFound, unprocessable } from '../common/api-errors';
import { APP_CONFIG, DATABASE } from '../common/tokens';
import type { AppConfig } from '../config';
import { CoverService, supervisionsOn } from '../cover/cover.service';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { coverSheetPolicyOfSchool } from '../school-settings/criteria';
import { bellTimesOn } from '../timetable/day-hours';

/** The audit action of every opening of a link without an account. */
export const PUBLIC_OPEN_ACTION = 'cover_sheet.public_open';

const SUPERVISION_REFUSALS: Record<SupervisionRefusal, string> = {
  supervision_off: 'La scuola non usa «classe vigilata da me».',
  no_access: 'Il tuo profilo non vede le supplenze del giorno.',
  campus_not_allowed: 'La classe è di un plesso che non vedi.',
  not_today: 'Si segna solo per le ore di oggi.',
  hour_not_uncovered: 'L’ora non è scoperta: qualcuno la copre già.',
  hour_past: 'L’ora è già finita.',
};

const linkInvalid = () =>
  notFound(
    'cover_sheet_link_invalid',
    'Il collegamento non è valido: chiedi alla presidenza quello nuovo.',
  );

const hashOf = (code: string) => createHash('sha256').update(code).digest('hex');

interface SheetOptions {
  date: string;
  campusId: string | null;
  /** Who reads it, for «mine»; null from a link. */
  readerId: string | null;
  canSupervise: boolean;
  campuses: { id: string; name: string }[];
}

/**
 * The day's cover sheet of the ATA personnel (SUB-9): what the cover dashboard knows, narrowed to
 * who covers what. It reads the dashboard (`CoverService.dashboardIn`) and leaves out the absent
 * teachers, the candidates, the subjects and every reason; it adds the room and the bell times.
 * The school chooses who sees it and where (`COVER_SHEET` in `criteria.ts`). Nothing here assigns:
 * only «classe vigilata da me», if the school uses it. A link per plesso with a code opens it on
 * the porter's phone, every opening audited.
 */
@Injectable()
export class CoverSheetService {
  constructor(
    private readonly actions: SchoolActions,
    private readonly cover: CoverService,
    @Inject(DATABASE) private readonly db: Database,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** The sheet of a day (today) for a plesso the reader may see. */
  sheet(ctx: SchoolContext, date: string, campusId: string | null): Promise<CoverSheet> {
    return this.actions.read(ctx, async (tx) => {
      const policy = await coverSheetPolicyOfSchool(tx);
      const access = await this.accessOf(tx, ctx, policy);
      const choice = sheetCampus(access, campusId);
      if (!choice.ok)
        throw forbidden(
          choice.reason === 'no_access' ? 'role_required' : 'campus_not_allowed',
          choice.reason === 'no_access'
            ? 'Il tuo profilo non vede le supplenze del giorno: lo sceglie la scuola.'
            : 'Vedi solo le supplenze del tuo plesso.',
        );
      // The ATA profiles read the sheet of the day only; the presidenza also other days (print).
      if (date !== todayInItaly() && !hasAnyRole(ctx, PRESIDENZA_ROLES))
        throw unprocessable('not_today', 'Il foglio delle supplenze è solo quello di oggi.');
      return this.build(tx, {
        date,
        campusId: choice.campusId,
        readerId: ctx.userId,
        canSupervise: policy.supervision && !hasAnyRole(ctx, PRESIDENZA_ROLES),
        campuses: await this.campusChoices(tx, access),
      });
    });
  }

  /** «Classe vigilata da me»: on an hour of today still uncovered, in a plesso the reader sees. */
  markSupervision(ctx: SchoolContext, input: MarkSupervision): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const policy = await coverSheetPolicyOfSchool(tx);
      // The presidenza assigns from the dashboard: the mark is of who watches the class.
      const access: CoverSheetAccess = hasAnyRole(ctx, PRESIDENZA_ROLES)
        ? { kind: 'none' }
        : await this.accessOf(tx, ctx, policy);
      // The cheap refusals before reading the whole dashboard of the day.
      if (!policy.supervision)
        throw unprocessable('supervision_off', SUPERVISION_REFUSALS.supervision_off);
      if (access.kind === 'none') throw forbidden('no_access', SUPERVISION_REFUSALS.no_access);
      if (input.date !== todayInItaly())
        throw unprocessable('not_today', SUPERVISION_REFUSALS.not_today);
      const board = await this.cover.dashboardIn(tx, input.date);
      const hour = board.uncovered.find(
        (h) => h.teachingId === input.teachingId && h.slot === input.slot,
      );
      const classGroupId =
        hour?.classGroupId ??
        board.covered.find((h) => h.teachingId === input.teachingId && h.slot === input.slot)
          ?.classGroupId;
      if (!classGroupId)
        throw unprocessable('hour_not_uncovered', SUPERVISION_REFUSALS.hour_not_uncovered);
      const [cls] = classGroupId
        ? await tx
            .select({ campusId: classGroups.campusId })
            .from(classGroups)
            .where(eq(classGroups.id, classGroupId))
        : [];
      const today = todayInItaly();
      const bells = await bellTimesOn(tx, input.date, cls?.campusId ?? null);
      const refusal = supervisionRefusal({
        policy,
        access,
        classCampusId: cls?.campusId ?? null,
        uncovered: Boolean(hour),
        today: input.date === today,
        when: sheetHourWhen(input.slot, bells, nowMinutes(input.date, today)),
      });
      if (refusal) {
        const message = SUPERVISION_REFUSALS[refusal];
        throw refusal === 'no_access' || refusal === 'campus_not_allowed'
          ? forbidden(refusal, message)
          : unprocessable(refusal, message);
      }
      if (!hour) throw unprocessable('hour_not_uncovered', SUPERVISION_REFUSALS.hour_not_uncovered);
      if (hour.supervision)
        throw conflict(
          'already_supervised',
          `La classe è già vigilata da ${hour.supervision.name}.`,
        );
      const id = newId('coverSupervision');
      await tx.insert(coverSupervisions).values({
        id,
        schoolId: ctx.schoolId,
        classGroupId: hour.classGroupId,
        teachingId: hour.teachingId,
        date: input.date,
        slot: input.slot,
        supervisedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'cover_supervision.mark',
          targetId: id,
          details: { ...input, classGroupId: hour.classGroupId },
        },
      };
    });
  }

  /** Taken back by who marked it, or by the presidenza, with a reason. */
  cancelSupervision(ctx: SchoolContext, id: string, reason: string): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(coverSupervisions).where(eq(coverSupervisions.id, id));
      if (!row) throw notFound('cover_supervision_not_found', 'Segnalazione inesistente.');
      if (row.supervisedBy !== ctx.userId) requireAnyRole(ctx, PRESIDENZA_ROLES);
      if (row.cancelledAt)
        throw conflict('already_cancelled', 'La segnalazione è già stata tolta.');
      await tx
        .update(coverSupervisions)
        .set(cancellationBy(ctx, reason))
        .where(eq(coverSupervisions.id, id));
      return {
        result: { id },
        record: { action: 'cover_supervision.cancel', targetId: id, details: { reason } },
      };
    });
  }

  /** The standing links of the plessi, with their last opening: never the code. */
  links(ctx: SchoolContext): Promise<CoverSheetLink[]> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ link: coverSheetLinks, campusName: campuses.name, by: users.displayName })
        .from(coverSheetLinks)
        .innerJoin(campuses, eq(campuses.id, coverSheetLinks.campusId))
        .innerJoin(users, eq(users.id, coverSheetLinks.createdBy))
        .where(isNull(coverSheetLinks.cancelledAt));
      const ids = rows.map((r) => r.link.id);
      const opened = ids.length
        ? await tx
            .select({ targetId: auditLog.targetId, at: max(auditLog.occurredAt) })
            .from(auditLog)
            .where(and(eq(auditLog.action, PUBLIC_OPEN_ACTION), inArray(auditLog.targetId, ids)))
            .groupBy(auditLog.targetId)
        : [];
      const lastOf = new Map(opened.map((o) => [o.targetId, o.at]));
      return rows
        .map(({ link, campusName, by }) => ({
          id: link.id,
          campusId: link.campusId,
          campusName,
          createdAt: link.createdAt.toISOString(),
          createdByName: by,
          lastOpenedAt: toIso(lastOf.get(link.id)),
        }))
        .sort((a, b) => a.campusName.localeCompare(b.campusName, 'it'));
    });
  }

  /**
   * A new code for a plesso: the standing link is cancelled and a new one written; the code is
   * in the answer this once, the register keeps only its SHA-256. Only if the school uses links.
   */
  rotateLink(ctx: SchoolContext, campusId: string): Promise<RotatedCoverSheetLink> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const policy = await coverSheetPolicyOfSchool(tx);
      if (!policy.publicLinks)
        throw unprocessable(
          'public_links_off',
          'La scuola non usa i collegamenti senza account: attivali nei parametri.',
        );
      const [campus] = await tx.select().from(campuses).where(eq(campuses.id, campusId));
      if (!campus) throw notFound('campus_not_found', 'Plesso inesistente.');
      const [previous] = await tx
        .select({ id: coverSheetLinks.id })
        .from(coverSheetLinks)
        .where(and(eq(coverSheetLinks.campusId, campusId), isNull(coverSheetLinks.cancelledAt)));
      if (previous)
        await tx
          .update(coverSheetLinks)
          .set(cancellationBy(ctx, 'Codice cambiato dalla presidenza'))
          .where(eq(coverSheetLinks.id, previous.id));
      const code = randomBytes(24).toString('base64url');
      const id = newId('coverSheetLink');
      await tx.insert(coverSheetLinks).values({
        id,
        schoolId: ctx.schoolId,
        campusId,
        codeHash: hashOf(code),
        createdBy: ctx.userId,
      });
      const [school] = await tx.select({ code: schools.ministryCode }).from(schools);
      // The code after `#`: the web server never receives it, only the page reads it.
      const path = `/scuole/${encodeURIComponent(school?.code ?? '')}/supplenze#${code}`;
      const url = `${this.config.WEB_ORIGIN.replace(/\/$/, '')}${path}`;
      const qr = qrEncode(url, { errorCorrection: 'M' });
      return {
        result: { id, campusId, code, path, url, qrRows: qr.ok ? qrRows(qr.code) : [] },
        // Never the code: only that it changed, and which link it replaced.
        record: {
          action: 'cover_sheet_link.rotate',
          targetId: id,
          details: { campusId, previousId: previous?.id ?? null },
        },
      };
    });
  }

  /** The link stops working, with a reason. */
  cancelLink(ctx: SchoolContext, id: string, reason: string): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(coverSheetLinks).where(eq(coverSheetLinks.id, id));
      if (!row) throw notFound('cover_sheet_link_not_found', 'Collegamento inesistente.');
      if (row.cancelledAt) throw conflict('already_cancelled', 'Il collegamento è già spento.');
      await tx
        .update(coverSheetLinks)
        .set(cancellationBy(ctx, reason))
        .where(eq(coverSheetLinks.id, id));
      return {
        result: { id },
        record: { action: 'cover_sheet_link.cancel', targetId: id, details: { reason } },
      };
    });
  }

  /**
   * The sheet of today from a link, without signing in: the school by its codice meccanografico,
   * the link by the hash of its code, standing and with the school still using links. Every
   * opening is a row of `audit_log` of the system. Rate limited per address as every public route
   * (`main.ts`); the code has 192 random bits.
   */
  async publicSheet(ministryCode: string, code: string): Promise<CoverSheet> {
    if (!looksLikeSheetCode(code)) throw linkInvalid();
    const school = await publicSchool(this.db, ministryCode);
    return this.actions.system(school.id, async (tx) => {
      const policy = await coverSheetPolicyOfSchool(tx);
      if (!policy.publicLinks) throw linkInvalid();
      const [link] = await tx
        .select()
        .from(coverSheetLinks)
        .where(
          and(eq(coverSheetLinks.codeHash, hashOf(code)), isNull(coverSheetLinks.cancelledAt)),
        );
      if (!link) throw linkInvalid();
      const sheet = await this.build(tx, {
        date: todayInItaly(),
        campusId: link.campusId,
        readerId: null,
        canSupervise: false,
        campuses: [],
      });
      return {
        result: sheet,
        record: {
          action: PUBLIC_OPEN_ACTION,
          targetId: link.id,
          details: { campusId: link.campusId },
        },
      };
    });
  }

  /** Who reads the sheet and where: the roles this session acts in, with their plesso. */
  private async accessOf(
    tx: TenantTransaction,
    ctx: SchoolContext,
    policy: CoverSheetPolicy,
  ): Promise<CoverSheetAccess> {
    const today = todayInItaly();
    const rows = await tx
      .select({ role: memberships.role, campusId: memberships.campusId })
      .from(memberships)
      .where(
        and(
          eq(memberships.userId, ctx.userId),
          or(isNull(memberships.startsOn), lte(memberships.startsOn, today)),
          or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
        ),
      );
    return coverSheetAccess(
      rows.filter((r) => ctx.effectiveRoles.includes(r.role)),
      policy,
      { presidenza: hasAnyRole(ctx, PRESIDENZA_ROLES) },
    );
  }

  private async campusChoices(tx: TenantTransaction, access: CoverSheetAccess) {
    if (access.kind === 'none') return [];
    const rows = await tx.select({ id: campuses.id, name: campuses.name }).from(campuses);
    return rows
      .filter((c) => access.kind === 'school' || access.campusIds.includes(c.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'it'));
  }

  /** The dashboard of the day narrowed to who covers what, with rooms and bell times. */
  private async build(tx: TenantTransaction, options: SheetOptions): Promise<CoverSheet> {
    const { date, campusId } = options;
    const board = await this.cover.dashboardIn(tx, date, campusId ?? undefined);
    const watched = await supervisionsOn(tx, date);
    const classIds = [
      ...new Set([
        ...board.uncovered.map((h) => h.classGroupId),
        ...board.covered.map((h) => h.classGroupId),
        ...board.classChanges.map((c) => c.classGroupId),
      ]),
    ];
    const classCampus = new Map(
      (classIds.length
        ? await tx
            .select({ id: classGroups.id, campusId: classGroups.campusId })
            .from(classGroups)
            .where(inArray(classGroups.id, classIds))
        : []
      ).map((c) => [c.id, c.campusId]),
    );
    const bellsByCampus = new Map<string | null, BellTime[]>();
    const bellsOf = async (classGroupId: string) => {
      const campus = classCampus.get(classGroupId) ?? null;
      let bells = bellsByCampus.get(campus);
      if (!bells) {
        bells = await bellTimesOn(tx, date, campus);
        bellsByCampus.set(campus, bells);
      }
      return bells;
    };
    const now = nowMinutes(date, todayInItaly());
    const rooms = await this.roomsOf(tx, date, [
      ...board.uncovered.map((h) => h.teachingId),
      ...board.covered.map((h) => h.teachingId),
    ]);
    const hours: CoverSheet['hours'] = [];
    const place = async (h: {
      teachingId: string;
      classGroupId: string;
      className: string;
      slot: number;
    }) => {
      const bell = (await bellsOf(h.classGroupId)).find((b) => b.slot === h.slot);
      return {
        teachingId: h.teachingId,
        classGroupId: h.classGroupId,
        className: h.className,
        room: rooms.get(`${h.teachingId}:${h.slot}`) ?? null,
        slot: h.slot,
        startsAt: bell ? formatClock(bell.start) : null,
        endsAt: bell ? formatClock(bell.end) : null,
        when: sheetHourWhen(h.slot, await bellsOf(h.classGroupId), now),
      };
    };
    for (const h of board.uncovered) {
      const mark = watched.get(`${h.teachingId}:${h.slot}`);
      hours.push({
        ...(await place(h)),
        status: 'uncovered',
        substituteName: null,
        supervision: mark
          ? { id: mark.id, name: mark.name, at: mark.at, mine: mark.userId === options.readerId }
          : null,
      });
    }
    for (const h of board.covered)
      hours.push({
        ...(await place(h)),
        status: h.kind === 'anticipation' ? 'anticipation' : 'covered',
        substituteName: h.substituteName,
        supervision: null,
      });
    hours.sort((a, b) => a.slot - b.slot || a.className.localeCompare(b.className, 'it'));
    const classChanges: CoverSheet['classChanges'] = [];
    for (const c of board.classChanges) {
      const bell = (await bellsOf(c.classGroupId)).find((b) => b.slot === c.atSlot);
      classChanges.push({
        classGroupId: c.classGroupId,
        className: c.className,
        kind: c.kind,
        atSlot: c.atSlot,
        atTime: bell ? formatClock(c.kind === 'late_entry' ? bell.start : bell.end) : null,
      });
    }
    const [school] = await tx.select({ name: schools.name }).from(schools);
    const [campus] = campusId
      ? await tx
          .select({ id: campuses.id, name: campuses.name })
          .from(campuses)
          .where(eq(campuses.id, campusId))
      : [];
    return {
      date,
      school: { name: school?.name ?? '' },
      campus: campus ?? null,
      campuses: options.campuses,
      generatedAt: new Date().toISOString(),
      canSupervise: options.canSupervise,
      hours,
      classChanges,
    };
  }

  /** The room of each hour (`teachingId:slot`) from the timetable of the day, when it says one. */
  private async roomsOf(tx: TenantTransaction, date: string, teachingIds: string[]) {
    const result = new Map<string, string>();
    if (teachingIds.length === 0) return result;
    const rows = await tx
      .select({ entry: timetableEntries, room: resources.name })
      .from(timetableEntries)
      .leftJoin(resources, eq(resources.id, timetableEntries.resourceId))
      .where(inArray(timetableEntries.teachingId, [...new Set(teachingIds)]));
    const roomOf = new Map(rows.map((r) => [r.entry.id, r.room]));
    for (const e of entriesOn(
      rows.map((r) => r.entry),
      date,
    )) {
      const room = roomOf.get(e.id);
      if (room) result.set(`${e.teachingId}:${e.slot}`, room);
    }
    return result;
  }
}

/** Minutes of the clock for `date`: now today, past every hour before it, before every after. */
function nowMinutes(date: string, today: string): number {
  if (date < today) return 24 * 60;
  if (date > today) return -1;
  return parseClock(clockInItaly()) ?? 0;
}

function toIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return (value instanceof Date ? value : new Date(value)).toISOString();
}
