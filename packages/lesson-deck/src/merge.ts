import { emptySlide, type ImageRef, type LessonDeck, type Slide } from './model';

/**
 * Never lose an edit (plan docs/plans/2026-11-21-lezioni.md §1, §2.6 and §5). The teacher writes in the
 * register while an agent writes on the file: two hands on the same lesson. In arthistory a conflict
 * refused the save and was solved only by forcing it, and on 21/09 an image picked online was lost. Here
 * two versions are merged by slide id and field by field, and an image the teacher picked never falls.
 *
 * No hash here (the package is pure): the API hashes `canonicalJson()` with `node:crypto` (LEZ-6), the
 * browser with WebCrypto only for local comparisons.
 */

/** A JSON value in canonical form. */
export type CanonicalValue =
  | string
  | number
  | boolean
  | CanonicalValue[]
  | { [key: string]: CanonicalValue };

function isEmpty(v: unknown): boolean {
  if (v === null || v === undefined || v === '' || v === false) return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === 'object') return Object.keys(v as object).length === 0;
  return false;
}

/**
 * Sorted keys; `null`, absent, `''`, `false`, `[]` and `{}` taken out of objects (empty is empty, however
 * it is written); `\r\n` as `\n` (a `<textarea>` sends Windows line ends). Inside a list every element
 * stays, because positions mean something (the game points to images by index).
 */
function canonical(v: unknown): CanonicalValue | undefined {
  if (typeof v === 'string') return v.replace(/\r\n/g, '\n');
  if (typeof v === 'number' || typeof v === 'boolean') return v;
  if (Array.isArray(v)) return v.map((x) => canonical(x) ?? null) as CanonicalValue[];
  if (v && typeof v === 'object') {
    const out: Record<string, CanonicalValue> = {};
    for (const key of Object.keys(v).sort()) {
      const value = canonical((v as Record<string, unknown>)[key]);
      if (!isEmpty(value)) out[key] = value as CanonicalValue;
    }
    return out;
  }
  return undefined;
}

/**
 * The deck in the form two versions are compared on. `deckId` and `basedOn` stay out: they say where a
 * file comes from, not what it says, so the same content exported from two versions has the same form.
 */
export function canonicalDeck(deck: LessonDeck): CanonicalValue {
  const { deckId: _id, basedOn: _version, ...content } = deck;
  return canonical(content) ?? {};
}

/** `canonicalDeck` as text: what the API hashes for the fingerprint (LEZ-6). */
export function canonicalJson(deck: LessonDeck): string {
  return JSON.stringify(canonicalDeck(deck));
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(canonical({ v: a })) === JSON.stringify(canonical({ v: b }));
}

const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));

// --- Fields ---

/** How a conflict on the field may be solved «tutti e due»: text goes to the Regia note, lists join. */
type FieldKind = 'text' | 'list' | 'images' | 'value';

interface FieldSpec {
  path: string;
  label: string;
  kind: FieldKind;
}

/** The fields of a deck, in the order a difference is told. */
export const DECK_FIELDS = [
  { path: 'title', label: 'titolo', kind: 'value' },
  { path: 'summary', label: 'sommario', kind: 'value' },
  { path: 'thread', label: 'filo rosso', kind: 'value' },
  { path: 'kind', label: 'tipo di lezione', kind: 'value' },
  { path: 'subject', label: 'materia', kind: 'value' },
  { path: 'schoolLevel', label: 'ordine di scuola', kind: 'value' },
  { path: 'year', label: 'anno di corso', kind: 'value' },
  { path: 'pages', label: 'pagine', kind: 'value' },
  { path: 'homework', label: 'compiti', kind: 'value' },
  { path: 'preset', label: 'regole', kind: 'value' },
] as const satisfies readonly FieldSpec[];

/** The fields of a slide, field by field; the notes split in their boxes. */
export const SLIDE_FIELDS = [
  { path: 'section', label: 'sezione', kind: 'value' },
  { path: 'title', label: 'titolo', kind: 'text' },
  { path: 'move', label: 'mossa', kind: 'value' },
  { path: 'minutes', label: 'minuti', kind: 'value' },
  { path: 'hidden', label: 'nascosta', kind: 'value' },
  { path: 'text', label: 'testo', kind: 'text' },
  { path: 'keyPoints', label: 'punti chiave', kind: 'list' },
  { path: 'card', label: 'scheda', kind: 'value' },
  { path: 'images', label: 'immagini', kind: 'images' },
  { path: 'deferCaption', label: 'didascalia rinviata', kind: 'value' },
  { path: 'otherSubjects', label: 'altre materie', kind: 'text' },
  { path: 'today', label: 'il guizzo', kind: 'text' },
  { path: 'resources', label: 'risorse', kind: 'list' },
  { path: 'pause', label: 'pausa', kind: 'value' },
  { path: 'game', label: 'gioco', kind: 'value' },
  { path: 'notes.study', label: 'testo di studio', kind: 'text' },
  { path: 'notes.private.direction', label: 'regia', kind: 'text' },
  { path: 'notes.private.spoken', label: 'parlato', kind: 'text' },
  { path: 'notes.private.questions', label: 'se te lo chiedono', kind: 'list' },
  { path: 'notes.private.dates', label: 'date', kind: 'list' },
  { path: 'notes.private.further', label: 'approfondimenti', kind: 'list' },
  { path: 'notes.private.links', label: 'collegamenti', kind: 'list' },
  { path: 'notes.pages', label: 'pagine del libro', kind: 'text' },
] as const satisfies readonly FieldSpec[];

const DIRECTION = 'notes.private.direction';

function read(obj: unknown, path: string): unknown {
  let v: unknown = obj;
  for (const key of path.split('.'))
    v = v && typeof v === 'object' ? (v as Record<string, unknown>)[key] : undefined;
  return v;
}

function write(obj: object, path: string, value: unknown): void {
  const keys = path.split('.');
  let target = obj as Record<string, unknown>;
  for (const key of keys.slice(0, -1)) {
    if (!target[key] || typeof target[key] !== 'object') target[key] = {};
    target = target[key] as Record<string, unknown>;
  }
  target[keys[keys.length - 1] as string] = clone(value);
}

// --- Differences ---

export type DeckChangeKind = 'changed' | 'added' | 'removed' | 'moved';

/** One difference, told in words: «slide 3 · testo di studio», «slide 5 aggiunta». */
export interface DeckChange {
  kind: DeckChangeKind;
  slideId: string | null;
  /** The field path (`notes.study`), or null for a whole slide. */
  field: string | null;
  label: string;
}

/** The ids of `a` that keep their order in `b` (longest common subsequence). */
function keptInOrder(a: string[], b: string[]): Set<string> {
  const n = a.length;
  const m = b.length;
  const table = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      const row = table[i] as number[];
      row[j] =
        a[i] === b[j]
          ? ((table[i + 1] as number[])[j + 1] as number) + 1
          : Math.max((table[i + 1] as number[])[j] as number, row[j + 1] as number);
    }
  }
  const kept = new Set<string>();
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      kept.add(a[i] as string);
      i += 1;
      j += 1;
    } else if (
      ((table[i + 1] as number[])[j] as number) >= ((table[i] as number[])[j + 1] as number)
    )
      i += 1;
    else j += 1;
  }
  return kept;
}

/** What changed from `a` to `b`, in words: the deck fields, then the slides in `b`'s order, then the removed. */
export function diffDecks(a: LessonDeck, b: LessonDeck): DeckChange[] {
  const changes: DeckChange[] = [];
  for (const f of DECK_FIELDS) {
    if (!same(read(a, f.path), read(b, f.path))) {
      changes.push({
        kind: 'changed',
        slideId: null,
        field: f.path,
        label: `presentazione · ${f.label}`,
      });
    }
  }
  const before = new Map(a.slides.map((s) => [s.id, s]));
  const after = new Set(b.slides.map((s) => s.id));
  const common = (list: Slide[], other: { has(id: string): boolean }) =>
    list.map((s) => s.id).filter((id) => other.has(id));
  const kept = keptInOrder(common(a.slides, after), common(b.slides, before));
  b.slides.forEach((slide, i) => {
    const old = before.get(slide.id);
    const n = i + 1;
    if (!old) {
      changes.push({ kind: 'added', slideId: slide.id, field: null, label: `slide ${n} aggiunta` });
      return;
    }
    if (!kept.has(slide.id)) {
      changes.push({ kind: 'moved', slideId: slide.id, field: null, label: `slide ${n} spostata` });
    }
    for (const f of SLIDE_FIELDS) {
      if (!same(read(old, f.path), read(slide, f.path))) {
        changes.push({
          kind: 'changed',
          slideId: slide.id,
          field: f.path,
          label: `slide ${n} · ${f.label}`,
        });
      }
    }
  });
  a.slides.forEach((slide, i) => {
    if (!after.has(slide.id)) {
      changes.push({
        kind: 'removed',
        slideId: slide.id,
        field: null,
        label: `slide ${i + 1} tolta`,
      });
    }
  });
  return changes;
}

// --- Merge ---

export const MERGE_CHOICES = ['mine', 'theirs', 'both'] as const;
export type MergeChoice = (typeof MERGE_CHOICES)[number];

/** The words of the three choices, as the teacher reads them. */
export const MERGE_CHOICE_LABELS: Record<MergeChoice, string> = {
  mine: 'mio',
  theirs: 'l’altro',
  both: 'tutti e due nella regia',
};

/**
 * `both_changed`: the same field of the same slide changed on both sides; `removed_and_changed`: one side
 * removed a slide the other changed; `teacher_image_removed`: the merge would drop an image the teacher
 * picked, which it never does on its own.
 */
export const MERGE_CONFLICT_REASONS = [
  'both_changed',
  'removed_and_changed',
  'teacher_image_removed',
] as const;
export type MergeConflictReason = (typeof MERGE_CONFLICT_REASONS)[number];

export interface MergeConflict {
  /** Stable: `<slideId>:<field>`, `<slideId>:slide` for a whole slide, `deck:<field>` and `deck:order`. */
  id: string;
  slideId: string | null;
  field: string;
  label: string;
  reason: MergeConflictReason;
  base: unknown;
  mine: unknown;
  theirs: unknown;
  /** The choices that make sense for this field. */
  choices: MergeChoice[];
  /** The choice applied in `deck`: the one asked, or the safe one (keep the teacher's text, keep images). */
  chosen: MergeChoice;
}

export interface MergeResult {
  deck: LessonDeck;
  conflicts: MergeConflict[];
}

const imageKey = (i: Pick<ImageRef, 'source' | 'ref'>) => `${i.source}|${i.ref}`;

function teacherImages(images: unknown): Set<string> {
  const out = new Set<string>();
  if (Array.isArray(images)) {
    for (const i of images as ImageRef[]) if (i?.pickedBy === 'teacher') out.add(imageKey(i));
  }
  return out;
}

/** Whether `images` keeps every teacher-picked image of the given lists. */
function keepsTeacherImages(images: unknown, ...from: unknown[]): boolean {
  const kept = new Set(Array.isArray(images) ? (images as ImageRef[]).map(imageKey) : []);
  return from.every((list) => [...teacherImages(list)].every((k) => kept.has(k)));
}

function joinLists(mine: unknown, theirs: unknown): unknown[] {
  const out = Array.isArray(mine) ? clone(mine as unknown[]) : [];
  for (const item of Array.isArray(theirs) ? (theirs as unknown[]) : []) {
    if (!out.some((x) => same(x, item))) out.push(clone(item));
  }
  return out;
}

function joinImages(mine: unknown, theirs: unknown): ImageRef[] {
  const out = Array.isArray(mine) ? clone(mine as ImageRef[]) : [];
  const keys = new Set(out.map(imageKey));
  for (const image of Array.isArray(theirs) ? (theirs as ImageRef[]) : []) {
    if (!keys.has(imageKey(image))) {
      out.push(clone(image));
      keys.add(imageKey(image));
    }
  }
  return out;
}

const ABSENT = Symbol('absent');

type Choices = Readonly<Record<string, MergeChoice>>;

interface FieldOutcome {
  value: unknown;
  conflict: MergeConflict | null;
  /** Text of the other side to keep in the Regia note, for a «tutti e due» on a text field. */
  aside: string | null;
}

function choicesFor(kind: FieldKind, inSlide: boolean): MergeChoice[] {
  if (kind === 'value' || (kind === 'text' && !inSlide)) return ['mine', 'theirs'];
  return ['mine', 'theirs', 'both'];
}

function mergeField(
  spec: FieldSpec,
  slideId: string | null,
  label: string,
  base: unknown,
  mine: unknown,
  theirs: unknown,
  asked: Choices,
): FieldOutcome {
  const id = `${slideId ?? 'deck'}:${spec.path}`;
  const baseValue = base === ABSENT ? undefined : base;
  let value: unknown;
  let reason: MergeConflictReason | null = null;
  if (same(mine, theirs)) value = mine;
  else if (base !== ABSENT && same(mine, baseValue)) value = theirs;
  else if (base !== ABSENT && same(theirs, baseValue)) value = mine;
  else reason = 'both_changed';

  let safe: MergeChoice = 'mine';
  if (spec.kind === 'images') {
    // Until the teacher answers, a dropped teacher image comes back with everything the other side added.
    if (reason === null && !keepsTeacherImages(value, mine, theirs))
      reason = 'teacher_image_removed';
    if (reason !== null && !keepsTeacherImages(mine, theirs)) reason = 'teacher_image_removed';
    if (reason === 'teacher_image_removed') safe = 'both';
  }
  if (reason === null) return { value: clone(value), conflict: null, aside: null };

  const choices = choicesFor(spec.kind, slideId !== null);
  const wanted = asked[id];
  const chosen = wanted && choices.includes(wanted) ? wanted : safe;
  const conflict: MergeConflict = {
    id,
    slideId,
    field: spec.path,
    label: `${label} · ${spec.label}`,
    reason,
    base: clone(baseValue),
    mine: clone(mine),
    theirs: clone(theirs),
    choices,
    chosen,
  };
  if (chosen === 'mine') return { value: clone(mine), conflict, aside: null };
  if (chosen === 'theirs') return { value: clone(theirs), conflict, aside: null };
  if (spec.kind === 'images') return { value: joinImages(mine, theirs), conflict, aside: null };
  if (spec.kind === 'list') return { value: joinLists(mine, theirs), conflict, aside: null };
  const other = typeof theirs === 'string' ? theirs : '';
  return {
    value: clone(mine),
    conflict,
    aside: other.trim() ? `[Dall’altra versione · ${spec.label}]\n${other}` : null,
  };
}

function mergeSlide(
  base: Slide | undefined,
  mine: Slide,
  theirs: Slide,
  label: string,
  asked: Choices,
  conflicts: MergeConflict[],
): Slide {
  // Fields this version does not list (a newer writer) follow my side.
  const out = clone(mine) as Slide;
  const asides: string[] = [];
  for (const spec of SLIDE_FIELDS) {
    const outcome = mergeField(
      spec,
      mine.id,
      label,
      base ? read(base, spec.path) : ABSENT,
      read(mine, spec.path),
      read(theirs, spec.path),
      asked,
    );
    write(out, spec.path, outcome.value);
    if (outcome.conflict) conflicts.push(outcome.conflict);
    if (outcome.aside) asides.push(outcome.aside);
  }
  if (asides.length > 0) {
    const direction = (read(out, DIRECTION) as string | undefined) ?? '';
    write(out, DIRECTION, [direction, ...asides].filter((t) => t.trim()).join('\n\n'));
  }
  return out;
}

const sameOrder = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/**
 * Merges two versions that started from `base`: `mine` is what is being saved, `theirs` the version
 * saved meanwhile (or the file an agent wrote). Slides are matched by id; different slides and different
 * fields merge on their own; the same field of the same slide changed on both sides is a conflict; an
 * image with `pickedBy: 'teacher'` is never dropped on its own. `choices` (by conflict id) solves the
 * conflicts; an unanswered one takes the safe choice, so `deck` is always whole and loses nothing the
 * teacher wrote. `deckId` and `basedOn` follow `mine`: the archive sets the version it becomes.
 */
export function mergeDecks(
  base: LessonDeck,
  mine: LessonDeck,
  theirs: LessonDeck,
  choices: Choices = {},
): MergeResult {
  const conflicts: MergeConflict[] = [];
  const deck = clone(mine);

  for (const spec of DECK_FIELDS) {
    const outcome = mergeField(
      spec,
      null,
      'presentazione',
      read(base, spec.path),
      read(mine, spec.path),
      read(theirs, spec.path),
      choices,
    );
    write(deck, spec.path, outcome.value);
    if (outcome.conflict) conflicts.push(outcome.conflict);
  }

  const baseById = new Map(base.slides.map((s) => [s.id, s]));
  const mineById = new Map(mine.slides.map((s) => [s.id, s]));
  const theirsById = new Map(theirs.slides.map((s) => [s.id, s]));
  const number = (id: string) => {
    const i = mine.slides.findIndex((s) => s.id === id);
    return `slide ${(i >= 0 ? i : theirs.slides.findIndex((s) => s.id === id)) + 1}`;
  };

  // The order: the side that moved slides wins; both moving them differently asks.
  const inAll = (list: Slide[]) =>
    list
      .map((s) => s.id)
      .filter((id) => baseById.has(id) && mineById.has(id) && theirsById.has(id));
  const baseOrder = inAll(base.slides);
  const mineOrder = inAll(mine.slides);
  const theirsOrder = inAll(theirs.slides);
  let lead: 'mine' | 'theirs' = sameOrder(mineOrder, baseOrder) ? 'theirs' : 'mine';
  if (
    !sameOrder(mineOrder, baseOrder) &&
    !sameOrder(theirsOrder, baseOrder) &&
    !sameOrder(mineOrder, theirsOrder)
  ) {
    const id = 'deck:order';
    const wanted = choices[id];
    lead = wanted === 'theirs' ? 'theirs' : 'mine';
    conflicts.push({
      id,
      slideId: null,
      field: 'order',
      label: 'presentazione · ordine delle slide',
      reason: 'both_changed',
      base: baseOrder,
      mine: mineOrder,
      theirs: theirsOrder,
      choices: ['mine', 'theirs'],
      chosen: lead,
    });
  }

  // Which slides stay, and how each is merged.
  const merged = new Map<string, Slide>();
  const ids = [...new Set([...mine.slides.map((s) => s.id), ...theirs.slides.map((s) => s.id)])];
  for (const id of ids) {
    const b = baseById.get(id);
    const m = mineById.get(id);
    const t = theirsById.get(id);
    if (m && t) {
      merged.set(id, mergeSlide(b, m, t, number(id), choices, conflicts));
      continue;
    }
    const kept = (m ?? t) as Slide;
    if (!b) {
      // Added on one side.
      merged.set(id, clone(kept));
      continue;
    }
    // Removed on one side: gone, unless the other side changed it or holds a teacher image.
    const changed = !same(canonical(b), canonical(kept));
    const teacher = teacherImages(kept.images).size > 0;
    if (!changed && !teacher) continue;
    const keepSide: MergeChoice = m ? 'mine' : 'theirs';
    const conflictId = `${id}:slide`;
    const wanted = choices[conflictId];
    const chosen: MergeChoice = wanted === 'mine' || wanted === 'theirs' ? wanted : keepSide;
    conflicts.push({
      id: conflictId,
      slideId: id,
      field: 'slide',
      label: `${number(id)} · ${m ? 'tolta dall’altra parte' : 'tolta in questa versione'}`,
      reason: teacher ? 'teacher_image_removed' : 'removed_and_changed',
      base: clone(b),
      mine: clone(m ?? null),
      theirs: clone(t ?? null),
      choices: ['mine', 'theirs'],
      chosen,
    });
    if (chosen === keepSide) merged.set(id, clone(kept));
  }

  // Lay the slides out: the leading side's order, then each slide of the other side after the one it followed.
  const [first, second] =
    lead === 'mine' ? [mine.slides, theirs.slides] : [theirs.slides, mine.slides];
  const order = first.map((s) => s.id).filter((id) => merged.has(id));
  const placed = new Set(order);
  let previous: string | null = null;
  for (const s of second) {
    if (!merged.has(s.id)) continue;
    if (!placed.has(s.id)) {
      const at = previous === null ? 0 : order.indexOf(previous) + 1;
      order.splice(at, 0, s.id);
      placed.add(s.id);
    }
    previous = s.id;
  }
  deck.slides = order.map((id) => merged.get(id) ?? emptySlide(id));
  return { deck, conflicts };
}
