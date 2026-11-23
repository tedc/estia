import {
  type CardTemplate,
  type ImageRef,
  isKnown,
  LESSON_IMAGE_BASES,
  LESSON_IMAGE_LICENCES,
  type LessonDeck,
  type LessonImageBasis,
  type LessonImageLicence,
  type Open,
  type Slide,
  type SlideCard,
  type SlideGame,
  type SlidePause,
  type SlideResource,
} from './model';

/**
 * What leaves the Regia (plan docs/plans/2026-11-21-lezioni.md §2.3 and §4): the projection never
 * carries the notes, whoever reads it. The Regia sends the wall slides already projected, and the server
 * builds with the same function what students and families read (LEZ-19).
 *
 * | Part                        | wall | students                    | families                             |
 * |-----------------------------|------|-----------------------------|--------------------------------------|
 * | study text, private, pages  | no   | no                          | no                                   |
 * | hidden slides               | no   | no                          | no                                   |
 * | art. 70-bis image           | yes  | yes                         | a placeholder with the caption       |
 * | unknown licence, basis none | yes  | no                          | no                                   |
 * | deferred caption            | off  | shown                       | shown                                |
 */

export const LESSON_AUDIENCES = ['wall', 'students', 'families'] as const;
export type LessonAudience = (typeof LESSON_AUDIENCES)[number];

export interface ProjectedImage {
  kind: 'image';
  source: string;
  ref: string;
  /** Empty on the wall when the slide defers its caption. */
  caption: string;
  licence: LessonImageLicence;
  basis: LessonImageBasis;
  origin: string | null;
  author: string;
  attribution: string;
  citation: string;
}

/** An image families may not see (art. 70-bis): only what it shows, in words. */
export interface ImagePlaceholder {
  kind: 'placeholder';
  caption: string;
  reason: 'art70bis';
}

export type ProjectedImageSlot = ProjectedImage | ImagePlaceholder;

export interface ProjectedSlide {
  id: string;
  section: string;
  title: string;
  move: string | null;
  minutes: number | null;
  text: string;
  keyPoints: string[];
  card: SlideCard | null;
  images: ProjectedImageSlot[];
  otherSubjects: string;
  today: string;
  resources: SlideResource[];
  pause: SlidePause | null;
  game: SlideGame | null;
}

export interface ProjectedDeck {
  audience: LessonAudience;
  title: string;
  summary: string;
  thread: string;
  kind: string;
  subject: string | null;
  schoolLevel: string | null;
  year: number | null;
  homework: string;
  slides: ProjectedSlide[];
}

/** The licence as the rules read it: a value this version does not know is `unknown`. */
export function knownLicence(licence: Open<LessonImageLicence>): LessonImageLicence {
  return isKnown(LESSON_IMAGE_LICENCES, licence) ? licence : 'unknown';
}

/** The basis as the rules read it: a value this version does not know is `none`. */
export function knownBasis(basis: Open<LessonImageBasis>): LessonImageBasis {
  return isKnown(LESSON_IMAGE_BASES, basis) ? basis : 'none';
}

/** Whether an image may reach students or families at all (LEZ-19 asks it to publish). */
export function imageMayLeaveClassroom(image: Pick<ImageRef, 'licence' | 'basis'>): boolean {
  return knownLicence(image.licence) !== 'unknown' && knownBasis(image.basis) !== 'none';
}

function projectImage(
  image: ImageRef,
  audience: LessonAudience,
  deferCaption: boolean,
): ProjectedImageSlot | null {
  const licence = knownLicence(image.licence);
  const basis = knownBasis(image.basis);
  if (audience !== 'wall' && !imageMayLeaveClassroom(image)) return null;
  if (audience === 'families' && basis === 'art70bis') {
    return { kind: 'placeholder', caption: image.caption, reason: 'art70bis' };
  }
  const hide = audience === 'wall' && deferCaption;
  return {
    kind: 'image',
    source: image.source,
    ref: image.ref,
    caption: hide ? '' : image.caption,
    licence,
    basis,
    origin: image.origin,
    author: hide ? '' : image.author,
    attribution: hide ? '' : image.attribution,
    citation: hide ? '' : image.citation,
  };
}

/** A game whose pictures point at the images that are still there (or at none), field by field. */
function projectGame(game: SlideGame | null, index: (i: number | null) => number | null) {
  if (!game) return null;
  switch (game.kind) {
    case 'cards':
      return {
        kind: game.kind,
        question: game.question,
        vote: game.vote,
        cards: game.cards.map((c) => ({
          image: index(c.image),
          label: c.label,
          title: c.title,
          text: c.text,
          tone: c.tone,
        })),
      };
    case 'timeline':
      return {
        kind: game.kind,
        question: game.question,
        stops: game.stops.map((s) => ({
          year: s.year,
          title: s.title,
          text: s.text,
          image: index(s.image),
          row: s.row,
        })),
      };
    case 'points':
      return {
        kind: game.kind,
        question: game.question,
        points: game.points.map((p) => ({ x: p.x, y: p.y, title: p.title, text: p.text })),
      };
  }
}

export interface ProjectOptions {
  /**
   * The card templates of the presentation's rules. Given, the wall draws only the fields a template
   * marks `projected`, in the template's order, and nothing of a card whose template it does not know
   * (the rest stays in the Regia and the handout). Students and families read the whole card.
   */
  templates?: readonly CardTemplate[];
}

function projectCard(
  card: SlideCard | null,
  audience: LessonAudience,
  templates: readonly CardTemplate[] | undefined,
): SlideCard | null {
  if (!card) return null;
  if (audience !== 'wall' || !templates)
    return { template: card.template, fields: { ...card.fields } };
  const template = templates.find((t) => t.id === card.template);
  const fields: Record<string, string> = {};
  for (const field of template?.fields ?? []) {
    if (field.projected && Object.hasOwn(card.fields, field.key)) {
      fields[field.key] = card.fields[field.key] as string;
    }
  }
  return { template: card.template, fields };
}

/** A slide as `audience` sees it, or null when it is hidden. Never the notes. */
export function projectSlide(
  slide: Slide,
  audience: LessonAudience,
  options: ProjectOptions = {},
): ProjectedSlide | null {
  if (slide.hidden) return null;
  const images: ProjectedImageSlot[] = [];
  const moved = new Map<number, number>();
  slide.images.forEach((image, i) => {
    const projected = projectImage(image, audience, slide.deferCaption);
    if (!projected) return;
    moved.set(i, images.length);
    images.push(projected);
  });
  const index = (i: number | null) => (i === null ? null : (moved.get(i) ?? null));
  return {
    id: slide.id,
    section: slide.section,
    title: slide.title,
    move: slide.move,
    minutes: slide.minutes,
    text: slide.text,
    keyPoints: [...slide.keyPoints],
    card: projectCard(slide.card, audience, options.templates),
    images,
    otherSubjects: slide.otherSubjects,
    today: slide.today,
    resources: slide.resources.map((r) => ({ title: r.title, url: r.url })),
    pause: slide.pause
      ? {
          kind: slide.pause.kind,
          question: slide.pause.question,
          options: [...slide.pause.options],
          correct: slide.pause.correct,
          answer: slide.pause.answer,
          competence: slide.pause.competence,
        }
      : null,
    game: projectGame(slide.game, index),
  };
}

/** The presentation as `audience` sees it: visible slides only, without notes or textbook pages. */
export function projectDeck(
  deck: LessonDeck,
  audience: LessonAudience,
  options: ProjectOptions = {},
): ProjectedDeck {
  return {
    audience,
    title: deck.title,
    summary: deck.summary,
    thread: deck.thread,
    kind: deck.kind,
    subject: deck.subject,
    schoolLevel: deck.schoolLevel,
    year: deck.year,
    homework: deck.homework,
    slides: deck.slides.flatMap((s) => {
      const projected = projectSlide(s, audience, options);
      return projected ? [projected] : [];
    }),
  };
}
