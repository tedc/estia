import { createHash } from 'node:crypto';

/**
 * The teacher's drawer (TOOL-48, decision «Il cassetto del docente» of 21/11/2026): the work of one
 * teacher in one school, of several genres (`DRAWER_GENRES`), with versions only added and a
 * withdrawal with a reason instead of a deletion. Teaching work only: never a field for a student.
 */

export type NewDrawerVersionCheck =
  | { ok: true; version: number }
  | { ok: false; reason: 'version_conflict' | 'unknown_version'; latest: number };

/**
 * Saving makes the version after the one the teacher was working on (`basedOn`). When a newer
 * one was saved in the meantime (another device, another window) the save is refused: never a
 * silent overwrite, like the Drive of TOOL-17. The client merges or asks the teacher.
 */
export function checkNewDrawerVersion(latest: number, basedOn: number): NewDrawerVersionCheck {
  if (basedOn > latest) return { ok: false, reason: 'unknown_version', latest };
  if (basedOn < latest) return { ok: false, reason: 'version_conflict', latest };
  return { ok: true, version: latest + 1 };
}

/** A folder is a path of levels («Seconde/Romanico»): at most eight, each up to 80 characters. */
export const DRAWER_FOLDER_LIMITS = { levels: 8, levelLength: 80 } as const;

export type DrawerFolderResult =
  | { ok: true; folder: string | null }
  | { ok: false; reason: 'too_deep' | 'too_long' };

export function normalizeDrawerFolder(input: string): DrawerFolderResult {
  const levels = input
    .split('/')
    .map((level) => level.trim().replace(/\s+/g, ' '))
    .filter((level) => level !== '');
  if (levels.length === 0) return { ok: true, folder: null };
  if (levels.length > DRAWER_FOLDER_LIMITS.levels) return { ok: false, reason: 'too_deep' };
  if (levels.some((level) => level.length > DRAWER_FOLDER_LIMITS.levelLength))
    return { ok: false, reason: 'too_long' };
  return { ok: true, folder: levels.join('/') };
}

/** The topics (argomenti) of an item: trimmed, without empty ones and repeats (case ignored). */
export function normalizeDrawerTopics(topics: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of topics) {
    const topic = raw.trim().replace(/\s+/g, ' ');
    const key = topic.toLocaleLowerCase('it');
    if (topic === '' || seen.has(key)) continue;
    seen.add(key);
    out.push(topic);
  }
  return out;
}

export type DrawerWithdrawalCheck =
  | { ok: true }
  | { ok: false; reason: 'already_withdrawn' }
  | { ok: false; reason: 'given_as_paper'; givenPapers: number };

/**
 * An item is withdrawn once. When one of its versions was given as the paper of an assessment
 * (PRV-1) the teacher must say so (`acknowledged`): the paper stays with the assessment.
 */
export function checkDrawerWithdrawal(item: {
  withdrawn: boolean;
  givenPapers: number;
  acknowledged: boolean;
}): DrawerWithdrawalCheck {
  if (item.withdrawn) return { ok: false, reason: 'already_withdrawn' };
  if (item.givenPapers > 0 && !item.acknowledged)
    return { ok: false, reason: 'given_as_paper', givenPapers: item.givenPapers };
  return { ok: true };
}

/** JSON with the keys of every object in order: the same content gives the same text. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/**
 * The fingerprint of a version's content, made by the server (never trusted from the client): it
 * tells an identical content apart, for example a file uploaded twice.
 */
export function drawerFingerprint(content: unknown): string {
  return createHash('sha256').update(canonicalJson(content)).digest('hex');
}
