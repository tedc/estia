import type {
  CardTemplate,
  LessonRules,
  LikelyQuestion,
  Slide,
  SlidePause,
  SlideResource,
} from '@registro/lesson-deck';

/**
 * The panels of the «Gobbo · solo per te» of the Regia (LEZ-9, plan docs/plans/2026-11-21-lezioni.md
 * §7). Their order and their names are part of what works in arthistory, not decoration: the move and
 * its hint, Testo/Parlato, the study text, «In aula», «Il guizzo», «Sul libro», «Altre materie», the
 * reading of the card, the dates, «Approfondimenti», «Da far esplorare», «Collegamenti», the pause with
 * its answer, «Se te lo chiedono». A panel is there only when the slide has its field. Pure: the
 * component draws the list as it is.
 */

export const GOBBO_ORDER = [
  'move',
  'view',
  'study',
  'direction',
  'today',
  'pages',
  'otherSubjects',
  'card',
  'dates',
  'further',
  'resources',
  'links',
  'pause',
  'questions',
] as const;
export type GobboPanelId = (typeof GOBBO_ORDER)[number];

/** In the gobbo: the study text, or the slide told aloud (V swaps them). */
export const GOBBO_VIEWS = ['study', 'spoken'] as const;
export type GobboView = (typeof GOBBO_VIEWS)[number];

export interface CardReadingEntry {
  label: string;
  text: string;
}

export type GobboPanel =
  | { id: 'move'; title: string; hint: string; active: boolean }
  | { id: 'view'; title: string; view: GobboView }
  | { id: 'study'; title: string; markdown: string }
  | { id: 'direction' | 'today' | 'pages' | 'otherSubjects'; title: string; markdown: string }
  | { id: 'card'; title: string; entries: CardReadingEntry[] }
  | { id: 'dates' | 'further' | 'links'; title: string; items: string[] }
  | { id: 'resources'; title: string; resources: SlideResource[] }
  | { id: 'pause'; title: string; pause: SlidePause; number: number }
  | { id: 'questions'; title: string; questions: LikelyQuestion[] };

const has = (s: string) => s.trim() !== '';
const nonEmpty = (list: string[]) => list.map((s) => s.trim()).filter(Boolean);

/**
 * The reading of the card: the fields the wall does not show, by reading level (what is seen, how it is
 * made, what it means), then the other ones with their label. A template the rules do not know: every
 * field, by its key.
 */
export function cardReading(
  slide: Pick<Slide, 'card'>,
  templates: readonly CardTemplate[],
): CardReadingEntry[] {
  const card = slide.card;
  if (!card) return [];
  const value = (key: string) => (Object.hasOwn(card.fields, key) ? (card.fields[key] ?? '') : '');
  const template = templates.find((t) => t.id === card.template);
  if (!template) {
    return Object.entries(card.fields)
      .filter(([, v]) => has(v))
      .map(([label, text]) => ({ label, text: text.trim() }));
  }
  const entries: CardReadingEntry[] = [];
  const used = new Set<string>();
  for (const level of template.readingLevels) {
    const text = level.fields
      .map((k) => {
        used.add(k);
        return value(k).trim();
      })
      .filter(Boolean)
      .join('\n\n');
    if (text) entries.push({ label: level.label, text });
  }
  for (const field of template.fields) {
    if (field.projected || used.has(field.key)) continue;
    const text = value(field.key).trim();
    if (text) entries.push({ label: field.label, text });
  }
  return entries;
}

const PAUSE_KIND: Record<string, string> = { closed: 'a scelta', open: 'aperta' };

/** «Pausa 2 · a scelta · lettura opera». */
export function pauseTitle(pause: SlidePause, number: number): string {
  const kind = PAUSE_KIND[pause.kind] ?? pause.kind;
  const competence = pause.competence ? pause.competence.toLowerCase().replace(/_/g, ' ') : '';
  return [`Pausa ${number}`, kind, competence].filter(Boolean).join(' · ');
}

export interface GobboOptions {
  rules: Pick<LessonRules, 'moves' | 'cardTemplates'>;
  view: GobboView;
  /** The number of the pause in the lesson: the third slide with one is «Pausa 3», as on the sheet. */
  pauseNumber: number;
}

export function gobboPanels(
  slide: Slide,
  { rules, view, pauseNumber }: GobboOptions,
): GobboPanel[] {
  const panels: GobboPanel[] = [];
  const notes = slide.notes;
  const priv = notes.private;
  const move = rules.moves.find((m) => m.id === slide.move);
  if (move) {
    panels.push({
      id: 'move',
      title: move.label,
      hint: move.hint,
      active: move.register === 'active',
    });
  }
  const study = has(notes.study);
  const spoken = has(priv.spoken);
  if (study && spoken) panels.push({ id: 'view', title: 'Testo o parlato', view });
  if (study || spoken) {
    const told = spoken && (view === 'spoken' || !study);
    panels.push({
      id: 'study',
      title: told ? 'Parlato' : 'Testo di studio',
      markdown: told ? priv.spoken : notes.study,
    });
  }
  if (has(priv.direction))
    panels.push({ id: 'direction', title: 'In aula', markdown: priv.direction });
  if (has(slide.today)) panels.push({ id: 'today', title: 'Il guizzo', markdown: slide.today });
  if (has(notes.pages)) panels.push({ id: 'pages', title: 'Sul libro', markdown: notes.pages });
  if (has(slide.otherSubjects))
    panels.push({ id: 'otherSubjects', title: 'Altre materie', markdown: slide.otherSubjects });
  const entries = cardReading(slide, rules.cardTemplates);
  if (entries.length > 0) {
    const label = rules.cardTemplates.find((t) => t.id === slide.card?.template)?.label;
    panels.push({
      id: 'card',
      title: label ? `Lettura della scheda: ${label}` : 'Lettura della scheda',
      entries,
    });
  }
  const dates = nonEmpty(priv.dates);
  if (dates.length > 0) panels.push({ id: 'dates', title: 'Date', items: dates });
  const further = nonEmpty(priv.further);
  if (further.length > 0) panels.push({ id: 'further', title: 'Approfondimenti', items: further });
  const resources = slide.resources.filter((r) => has(r.url) || has(r.title));
  if (resources.length > 0) panels.push({ id: 'resources', title: 'Da far esplorare', resources });
  const links = nonEmpty(priv.links);
  if (links.length > 0) panels.push({ id: 'links', title: 'Collegamenti', items: links });
  if (slide.pause) {
    panels.push({
      id: 'pause',
      title: pauseTitle(slide.pause, pauseNumber),
      pause: slide.pause,
      number: pauseNumber,
    });
  }
  const questions = priv.questions.filter((q) => has(q.q));
  if (questions.length > 0) panels.push({ id: 'questions', title: 'Se te lo chiedono', questions });
  return panels;
}

/** The number of the pause of every slide among `slides` (0: none), counted from 1. */
export function pauseNumbers(slides: readonly Pick<Slide, 'pause'>[]): number[] {
  let n = 0;
  return slides.map((s) => (s.pause ? ++n : 0));
}

/** An address a resource may open: only the web (never `javascript:` or a file of the machine). */
export function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null;
  } catch {
    return null;
  }
}
