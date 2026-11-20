import type { BellTime } from './clock';
import type { Role } from './vocabulary';

/**
 * The day's cover sheet for the collaboratori scolastici (SUB-9): in read only, the hours left
 * uncovered now and later (class, room, hour), who comes to cover them, the classes to watch until
 * someone arrives, the classes that enter later or leave earlier. Never why a teacher is absent nor
 * any other data of the personnel: only who covers what. The school chooses which ATA profiles see
 * it, and whether for their own plesso or the whole school.
 */

/** Where a profile sees the sheet: its own plesso (the starting value) or the whole school. */
export const COVER_SHEET_SCOPES = ['campus', 'school'] as const;
export type CoverSheetScope = (typeof COVER_SHEET_SCOPES)[number];

/** The ATA profiles a school may give the sheet to: the DSGA and the assistants of every area. */
export const COVER_SHEET_PROFILES: readonly Role[] = [
  'school_assistant',
  'dsga',
  'technical_assistant',
  'admin_assistant_students',
  'admin_assistant_staff',
  'secretary',
];

export interface CoverSheetPolicy {
  /** The ATA roles that see the sheet. */
  profiles: readonly Role[];
  scope: CoverSheetScope;
  /** Whether who sees it may mark «classe vigilata da me» on an uncovered hour. */
  supervision: boolean;
  /** Whether the links per plesso without a personal account work (the porter's phone). */
  publicLinks: boolean;
}

/** Collaboratori scolastici and the DSGA, each for their own plesso; nothing else until chosen. */
export const DEFAULT_COVER_SHEET_POLICY: Readonly<CoverSheetPolicy> = {
  profiles: ['school_assistant', 'dsga'],
  scope: 'campus',
  supervision: false,
  publicLinks: false,
};

export type CoverSheetPolicyCheck = { ok: true } | { ok: false; reason: 'not_an_ata_profile' };

/** Only ATA profiles: teachers and the presidenza have the dashboard. */
export function checkCoverSheetPolicy(
  policy: Pick<CoverSheetPolicy, 'profiles'>,
): CoverSheetPolicyCheck {
  return policy.profiles.every((r) => COVER_SHEET_PROFILES.includes(r))
    ? { ok: true }
    : { ok: false, reason: 'not_an_ata_profile' };
}

/**
 * The stored choice as the register reads it: a profile it no longer knows is skipped, a scope it
 * does not know reads as the plesso, the narrower one.
 */
export function coverSheetPolicyOf(stored: {
  profiles: readonly string[];
  scope: string;
  supervision: boolean;
  publicLinks: boolean;
}): CoverSheetPolicy {
  return {
    profiles: [...new Set(stored.profiles)].filter((r): r is Role =>
      COVER_SHEET_PROFILES.includes(r as Role),
    ),
    scope: stored.scope === 'school' ? 'school' : 'campus',
    supervision: stored.supervision,
    publicLinks: stored.publicLinks,
  };
}

/** A role of the person in the school, with the plesso it works in (null: the whole school). */
export interface SheetMembership {
  role: Role;
  campusId: string | null;
}

/** What a person sees: nothing, the whole school, or some plessi. */
export type CoverSheetAccess =
  | { kind: 'none' }
  | { kind: 'school' }
  | { kind: 'campus'; campusIds: readonly string[] };

/**
 * Who sees the sheet and where. The presidenza sees every plesso (it prints the sheet and checks
 * what the front desk reads). A chosen ATA profile sees the whole school when the school says so,
 * else the plessi of its roles: a role with no plesso works for the whole school.
 */
export function coverSheetAccess(
  memberships: readonly SheetMembership[],
  policy: CoverSheetPolicy,
  options: { presidenza: boolean },
): CoverSheetAccess {
  if (options.presidenza) return { kind: 'school' };
  const chosen = memberships.filter((m) => policy.profiles.includes(m.role));
  if (chosen.length === 0) return { kind: 'none' };
  if (policy.scope === 'school' || chosen.some((m) => m.campusId === null))
    return { kind: 'school' };
  return { kind: 'campus', campusIds: [...new Set(chosen.map((m) => m.campusId as string))] };
}

export type SheetCampusChoice =
  | { ok: true; campusId: string | null }
  | { ok: false; reason: 'no_access' | 'campus_not_allowed' };

/**
 * The plesso the sheet is about: the one asked, if the person may see it; else their first plesso,
 * or the whole school (null) for who sees it all.
 */
export function sheetCampus(access: CoverSheetAccess, requested: string | null): SheetCampusChoice {
  if (access.kind === 'none') return { ok: false, reason: 'no_access' };
  if (access.kind === 'school') return { ok: true, campusId: requested };
  if (requested === null) return { ok: true, campusId: access.campusIds[0] ?? null };
  return access.campusIds.includes(requested)
    ? { ok: true, campusId: requested }
    : { ok: false, reason: 'campus_not_allowed' };
}

/** Where an hour stands at a clock time: done, going on, still to come; null without bell times. */
export type SheetHourWhen = 'past' | 'now' | 'later';

export function sheetHourWhen(
  slot: number,
  bells: readonly BellTime[],
  nowMinutes: number,
): SheetHourWhen | null {
  const bell = bells.find((b) => b.slot === slot);
  if (!bell) return null;
  if (nowMinutes >= bell.end) return 'past';
  if (nowMinutes >= bell.start) return 'now';
  return 'later';
}

export type SupervisionRefusal =
  | 'supervision_off'
  | 'no_access'
  | 'hour_not_uncovered'
  | 'campus_not_allowed'
  | 'not_today'
  | 'hour_past';

/**
 * Whether a person may mark «classe vigilata da me» on an hour: only if the school uses the mark,
 * the person sees the sheet of the class's plesso, the hour is of today, still uncovered and not
 * over.
 */
export function supervisionRefusal(input: {
  policy: CoverSheetPolicy;
  access: CoverSheetAccess;
  classCampusId: string | null;
  uncovered: boolean;
  today: boolean;
  when: SheetHourWhen | null;
}): SupervisionRefusal | null {
  if (!input.policy.supervision) return 'supervision_off';
  if (input.access.kind === 'none') return 'no_access';
  if (
    input.access.kind === 'campus' &&
    (input.classCampusId === null || !input.access.campusIds.includes(input.classCampusId))
  )
    return 'campus_not_allowed';
  if (!input.today) return 'not_today';
  if (!input.uncovered) return 'hour_not_uncovered';
  if (input.when === 'past') return 'hour_past';
  return null;
}

/** Characters of a link code: 24 random bytes in base64url, 32 characters. */
export const COVER_SHEET_CODE_LENGTH = 32;

/** Whether a string can be a link code at all, before hashing it (refuses junk cheaply). */
export function looksLikeSheetCode(value: string): boolean {
  return value.length === COVER_SHEET_CODE_LENGTH && /^[A-Za-z0-9_-]+$/.test(value);
}
