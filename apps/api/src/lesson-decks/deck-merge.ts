/**
 * The canonical form and the slide-by-slide merge of a presentation of «Lezioni».
 *
 * STAND-IN for LEZ-4 (`canonicalDeck` and `mergeDecks` of `packages/lesson-deck/src/merge.ts`), which
 * is not on this branch yet: same names, same rules (docs/tasks/LEZ-4.md), plain objects in and out.
 * When the package lands the integrator imports those two functions from `@registro/lesson-deck`
 * and deletes this file; the tests of `deck-merge.test.ts` move to the package or stay as a check.
 * Pure: no Node built-ins, no packages (the API hashes the canonical form, LEZ-6).
 */

export type DeckObject = Record<string, unknown>;

/** A field both sides changed differently. `slideId: null` is a field of the deck or its order. */
export interface DeckConflict {
  slideId: string | null;
  field: string;
}

export interface DeckMerge {
  /** The merged deck; on a conflict the field holds «mine» until the teacher chooses. */
  deck: DeckObject;
  conflicts: DeckConflict[];
}

/**
 * Keys in order; `null`, empty strings, `false` and empty lists left out; `\r\n` as `\n`. Two decks
 * that differ only in defaults or line ends have the same form, so the same fingerprint.
 */
export function canonicalDeck(deck: DeckObject): DeckObject {
  return (canonical(deck) ?? {}) as DeckObject;
}

function canonical(value: unknown): unknown {
  if (typeof value === 'string') return value === '' ? undefined : value.replace(/\r\n/g, '\n');
  if (value === null || value === undefined || value === false) return undefined;
  if (Array.isArray(value)) {
    if (value.length === 0) return undefined;
    // Inside a list every element keeps its place (an image is pointed at by its index).
    return value.map((v) => canonical(v) ?? null);
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as object).sort()) {
      const v = canonical((value as Record<string, unknown>)[key]);
      if (v !== undefined) out[key] = v;
    }
    return out;
  }
  return value;
}

const same = (a: unknown, b: unknown) =>
  JSON.stringify(canonical(a) ?? null) === JSON.stringify(canonical(b) ?? null);

type Pick3 = { ok: true; value: unknown } | { ok: false };

/** One field, three ways: a change made by one side wins; two different changes conflict. */
function merge3(base: unknown, mine: unknown, theirs: unknown): Pick3 {
  if (same(mine, theirs)) return { ok: true, value: mine };
  if (same(mine, base)) return { ok: true, value: theirs };
  if (same(theirs, base)) return { ok: true, value: mine };
  return { ok: false };
}

const imageKey = (image: unknown) => {
  const i = image as { source?: unknown; ref?: unknown };
  return `${String(i?.source)}|${String(i?.ref)}`;
};

/** The images of a slide chosen by the teacher (the rule of 21/09: a merge never drops them). */
function teacherImages(slide: DeckObject | undefined): string[] {
  const images = slide?.images;
  if (!Array.isArray(images)) return [];
  return images.filter((i) => (i as { pickedBy?: unknown })?.pickedBy === 'teacher').map(imageKey);
}

function keysOf(...objects: (DeckObject | undefined)[]): string[] {
  const keys: string[] = [];
  for (const o of objects)
    for (const k of Object.keys(o ?? {})) if (!keys.includes(k)) keys.push(k);
  return keys;
}

function mergeFields(
  base: DeckObject,
  mine: DeckObject,
  theirs: DeckObject,
  skip: string[],
  slideId: string | null,
  conflicts: DeckConflict[],
): DeckObject {
  const out: DeckObject = {};
  for (const key of keysOf(mine, theirs, base)) {
    if (skip.includes(key)) continue;
    const pick = merge3(base[key], mine[key], theirs[key]);
    if (!pick.ok) conflicts.push({ slideId, field: key });
    const value = pick.ok ? pick.value : mine[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

function mergeSlide(
  id: string,
  base: DeckObject | undefined,
  mine: DeckObject,
  theirs: DeckObject,
  conflicts: DeckConflict[],
): DeckObject {
  const merged = mergeFields(base ?? {}, mine, theirs, [], id, conflicts);
  if (!conflicts.some((c) => c.slideId === id && c.field === 'images')) {
    const kept = new Set((Array.isArray(merged.images) ? merged.images : []).map(imageKey));
    const wanted = [...teacherImages(mine), ...teacherImages(theirs)];
    if (wanted.some((k) => !kept.has(k))) conflicts.push({ slideId: id, field: 'images' });
  }
  return merged;
}

function slidesOf(deck: DeckObject): DeckObject[] {
  return Array.isArray(deck.slides) ? (deck.slides as DeckObject[]) : [];
}

const idOf = (slide: DeckObject) => String(slide.id);

/**
 * `base` is the version the file or the window started from, `mine` what is being saved, `theirs`
 * the newest version saved meanwhile. Slides are matched by `id`, then field by field.
 */
export function mergeDecks(base: DeckObject, mine: DeckObject, theirs: DeckObject): DeckMerge {
  const conflicts: DeckConflict[] = [];
  const deck = mergeFields(base, mine, theirs, ['slides'], null, conflicts);

  const b = new Map(slidesOf(base).map((s) => [idOf(s), s]));
  const m = new Map(slidesOf(mine).map((s) => [idOf(s), s]));
  const t = new Map(slidesOf(theirs).map((s) => [idOf(s), s]));
  const merged = new Map<string, DeckObject>();
  for (const id of [...m.keys(), ...t.keys(), ...b.keys()]) {
    if (merged.has(id)) continue;
    const [inB, inM, inT] = [b.get(id), m.get(id), t.get(id)];
    if (inM && inT) merged.set(id, mergeSlide(id, inB, inM, inT, conflicts));
    else if (inM || inT) {
      const present = (inM ?? inT) as DeckObject;
      if (!inB) merged.set(id, present);
      // Removed by one side: gone only if the other did not change it and holds no image
      // chosen by the teacher.
      else if (!same(present, inB) || teacherImages(present).length > 0) {
        conflicts.push({ slideId: id, field: 'slide' });
        merged.set(id, present);
      }
    }
  }

  const common = [...merged.keys()].filter((id) => b.has(id) && m.has(id) && t.has(id));
  const order = (deck: DeckObject) =>
    slidesOf(deck)
      .map(idOf)
      .filter((id) => common.includes(id));
  const [bo, mo, to] = [order(base), order(mine), order(theirs)];
  let skeleton = mo;
  if (!same(mo, to)) {
    if (same(mo, bo)) skeleton = to;
    else if (!same(to, bo)) conflicts.push({ slideId: null, field: 'order' });
  }
  const placed = [...skeleton];
  for (const side of [mine, theirs]) {
    let previous: string | null = null;
    for (const id of slidesOf(side).map(idOf)) {
      if (merged.has(id) && !placed.includes(id))
        placed.splice(previous === null ? 0 : placed.indexOf(previous) + 1, 0, id);
      if (placed.includes(id)) previous = id;
    }
  }
  deck.slides = placed.map((id) => merged.get(id) as DeckObject);
  return { deck, conflicts };
}
