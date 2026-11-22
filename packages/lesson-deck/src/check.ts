import { fromFile } from './file';
import { isKnown, type LessonDeck, type Slide } from './model';
import { type LessonRules, type Measure, PRESETS } from './presets';
import { knownBasis, knownLicence } from './project';

/**
 * The checks of a presentation (LEZ-3): advice that never blocks saving or teaching. The editor shows
 * them as «Da sistemare», the command line check-deck prints them (LEZ-14), publishing to students asks
 * that none is `needed_to_publish` (LEZ-19).
 *
 * The codes are stable: a code is added at the end, never renamed (the tool and the agents read them).
 */
export const LESSON_CHECK_CODES = [
  'file_invalid',
  'file_migrated',
  'preset_unknown',
  'deck_title_missing',
  'deck_slide_count',
  'deck_minutes',
  'image_basis_missing',
  'image_licence_unknown',
  'image_caption_missing',
  'section_unknown',
  'section_count',
  'section_order',
  'section_card_missing',
  'move_missing',
  'move_unknown',
  'minutes_missing',
  'passive_streak',
  'text_too_long',
  'key_points_count',
  'key_point_too_long',
  'study_short',
  'study_too_long',
  'card_template_unknown',
  'card_field_missing',
  'card_photos_few',
  'pause_question_missing',
  'pause_closed_incomplete',
  'pause_open_with_options',
  'pause_competence_unknown',
  'game_image_missing',
  'teacher_local_work_missing',
  'teacher_local_work_minutes',
  'teacher_study_short',
  'teacher_incursion_missing',
  'teacher_pages_missing',
] as const;
export type LessonCheckCode = (typeof LESSON_CHECK_CODES)[number];

/**
 * The only checks that stop publishing: an image without a legal basis or with an unknown licence, and a
 * broken file. No layer of the rules turns them off or lowers them.
 */
export const LESSON_PUBLISH_CHECKS = [
  'file_invalid',
  'image_basis_missing',
  'image_licence_unknown',
] as const satisfies readonly LessonCheckCode[];

export const LESSON_CHECK_SEVERITIES = ['advice', 'needed_to_publish'] as const;
export type LessonCheckSeverity = (typeof LESSON_CHECK_SEVERITIES)[number];

export interface DeckCheck {
  code: LessonCheckCode;
  severity: LessonCheckSeverity;
  /** The slide it is about, or null for the whole presentation. */
  slideId: string | null;
  /** The field, as a path in the file (`notes.study`, `images[1].basis`), or null. */
  field: string | null;
  /** In Italian, for the teacher: what is wrong and what to do. */
  message: string;
}

function severityOf(code: LessonCheckCode): LessonCheckSeverity {
  return (LESSON_PUBLISH_CHECKS as readonly string[]).includes(code)
    ? 'needed_to_publish'
    : 'advice';
}

/** Whether nothing stops publishing. */
export function canPublish(checks: readonly DeckCheck[]): boolean {
  return checks.every((c) => c.severity !== 'needed_to_publish');
}

const passiveCount = (n: number) => (n === 1 ? 'una mossa passiva' : `${n} mosse passive`);

/** Every check of a presentation already read, with the rules joined by `resolveRules`. */
export function checkDeck(deck: LessonDeck, rules: LessonRules): DeckCheck[] {
  const out: DeckCheck[] = [];
  const add = (
    code: LessonCheckCode,
    slide: { id: string; position: number; title: string } | null,
    field: string | null,
    what: string,
  ) => {
    const severity = severityOf(code);
    if (severity === 'advice' && rules.checks[code] === 'off') return;
    const where = slide ? `Slide ${slide.position} «${slide.title || 'senza titolo'}»: ` : '';
    out.push({ code, severity, slideId: slide?.id ?? null, field, message: `${where}${what}` });
  };

  const visible = deck.slides
    .map((s, i) => ({ slide: s, at: { id: s.id, position: i + 1, title: s.title } }))
    .filter(({ slide }) => !slide.hidden);
  const measure: Measure | undefined = rules.measures[deck.kind] ?? rules.measures.lesson;
  const { limits } = rules;

  // The whole presentation.
  if (!PRESETS.some((p) => p.id === deck.preset)) {
    add(
      'preset_unknown',
      null,
      'preset',
      `Il preset «${deck.preset}» non si conosce: la presentazione è controllata con «${rules.label}».`,
    );
  }
  if (!deck.title.trim())
    add('deck_title_missing', null, 'title', 'Manca il titolo della presentazione.');
  if (measure) {
    const n = visible.length;
    if (outside(n, measure.slidesMin, measure.slidesMax)) {
      add(
        'deck_slide_count',
        null,
        'slides',
        `${n} slide, per questo tipo di lezione ne servono ${range(measure.slidesMin, measure.slidesMax)}.`,
      );
    }
    const minutes = visible.reduce((sum, { slide }) => sum + (slide.minutes ?? 0), 0);
    if (outside(minutes, measure.minutesMin, measure.minutesMax)) {
      add(
        'deck_minutes',
        null,
        'slides',
        `La lezione dura ${minutes} minuti, per questo tipo ne servono ${range(measure.minutesMin, measure.minutesMax)}.`,
      );
    }
  }

  // Slide by slide.
  const sections = new Map(rules.sections.map((s) => [s.id, s]));
  const moves = new Map(rules.moves.map((m) => [m.id as string, m]));
  const templates = new Map(rules.cardTemplates.map((t) => [t.id, t]));
  let highestPhase = Number.NEGATIVE_INFINITY;
  let streak = 0;

  for (const { slide, at } of visible) {
    for (const [k, img] of slide.images.entries()) {
      if (knownBasis(img.basis) === 'none') {
        add(
          'image_basis_missing',
          at,
          `images[${k}].basis`,
          `l’immagine ${k + 1} non ha una base legale (licenza o art. 70-bis): serve per pubblicarla agli studenti.`,
        );
      }
      if (knownLicence(img.licence) === 'unknown') {
        add(
          'image_licence_unknown',
          at,
          `images[${k}].licence`,
          `la licenza dell’immagine ${k + 1} è sconosciuta: si vede in classe, ma per pubblicarla serve saperla.`,
        );
      }
      if (!img.caption.trim()) {
        add(
          'image_caption_missing',
          at,
          `images[${k}].caption`,
          `l’immagine ${k + 1} non ha didascalia: scrivi che cosa mostra (è anche il testo alternativo).`,
        );
      }
    }

    const section = sections.get(slide.section);
    if (!section) {
      add(
        'section_unknown',
        at,
        'section',
        slide.section.trim()
          ? `la sezione «${slide.section}» non è fra quelle del preset (${rules.sections.map((s) => s.id).join(', ')}).`
          : 'manca la sezione.',
      );
    } else {
      if (measure?.sectionOrder && section.phase < highestPhase) {
        add(
          'section_order',
          at,
          'section',
          `la sezione «${section.label}» viene dopo sezioni che di solito la seguono: le sezioni vanno in ordine.`,
        );
      }
      highestPhase = Math.max(highestPhase, section.phase);
      if (section.card && slide.card?.template !== section.card) {
        const label = templates.get(section.card)?.label ?? section.card;
        add(
          'section_card_missing',
          at,
          'card',
          `una slide della sezione «${section.label}» porta la scheda «${label}».`,
        );
      }
    }

    const move = slide.move === null ? null : moves.get(slide.move);
    if (slide.move === null)
      add('move_missing', at, 'move', 'manca la mossa: che cosa fa la classe?');
    else if (!move)
      add('move_unknown', at, 'move', `la mossa «${slide.move}» non è fra quelle del preset.`);
    if (move?.register === 'passive') {
      streak += 1;
      if (limits.maxPassiveStreak !== null && streak === limits.maxPassiveStreak + 1) {
        add(
          'passive_streak',
          at,
          'move',
          `${passiveCount(streak)} di fila (al massimo ${limits.maxPassiveStreak}): spezza con una domanda o un’attività.`,
        );
      }
    } else streak = 0;

    if (slide.minutes === null)
      add('minutes_missing', at, 'minutes', 'mancano i minuti della slide.');

    if (limits.textMaxChars !== null && slide.text.length > limits.textMaxChars) {
      add(
        'text_too_long',
        at,
        'text',
        `il testo proiettato ha ${slide.text.length} caratteri (al massimo ${limits.textMaxChars}).`,
      );
    }
    const imageOnly = slide.images.length > 0 && !slide.text.trim();
    const points = slide.keyPoints.length;
    const tooFew = !imageOnly && limits.keyPointsMin !== null && points < limits.keyPointsMin;
    const tooMany = limits.keyPointsMax !== null && points > limits.keyPointsMax;
    if (tooFew || tooMany) {
      add(
        'key_points_count',
        at,
        'keyPoints',
        `${points} punti chiave (ne servono ${range(imageOnly ? 0 : limits.keyPointsMin, limits.keyPointsMax)}).`,
      );
    }
    if (limits.keyPointMaxChars !== null) {
      for (const [k, p] of slide.keyPoints.entries()) {
        if (p.length > limits.keyPointMaxChars) {
          add(
            'key_point_too_long',
            at,
            `keyPoints[${k}]`,
            `il punto chiave ${k + 1} ha ${p.length} caratteri (al massimo ${limits.keyPointMaxChars}).`,
          );
        }
      }
    }

    const study = slide.notes.study.trim();
    if (limits.studyMinChars !== null && study.length < limits.studyMinChars) {
      add(
        'study_short',
        at,
        'notes.study',
        study
          ? `il testo di studio ha ${study.length} caratteri (almeno ${limits.studyMinChars}).`
          : 'manca il testo di studio, quello che leggi mentre insegni.',
      );
    }
    const wordCount = study ? study.split(/\s+/).length : 0;
    if (
      limits.studyWordsPerMinute !== null &&
      slide.minutes &&
      wordCount > limits.studyWordsPerMinute * slide.minutes
    ) {
      add(
        'study_too_long',
        at,
        'notes.study',
        `il testo di studio ha ${wordCount} parole per ${slide.minutes} minuti (al massimo ${limits.studyWordsPerMinute * slide.minutes}).`,
      );
    }

    if (slide.card) {
      const template = templates.get(slide.card.template);
      if (!template) {
        add(
          'card_template_unknown',
          at,
          'card.template',
          `la scheda «${slide.card.template}» non è fra quelle del preset.`,
        );
      } else {
        for (const f of template.fields) {
          if (f.required && !slide.card.fields[f.key]?.trim()) {
            add(
              'card_field_missing',
              at,
              `card.fields.${f.key}`,
              `nella scheda manca «${f.label}».`,
            );
          }
        }
        const value = template.photos.field ? slide.card.fields[template.photos.field] : undefined;
        const needed =
          (value !== undefined ? template.photos.byValue[value] : undefined) ??
          template.photos.minimum;
        if (slide.images.length < needed) {
          add(
            'card_photos_few',
            at,
            'images',
            `${slide.images.length === 1 ? 'una foto' : `${slide.images.length} foto`}: per ${value ? `«${value}»` : 'questa scheda'} ne servono almeno ${needed} (altri punti di vista, un particolare).`,
          );
        }
      }
    }

    const pause = slide.pause;
    if (pause) {
      if (!pause.question.trim())
        add('pause_question_missing', at, 'pause.question', 'la pausa non ha la domanda.');
      if (
        pause.kind === 'closed' &&
        (pause.options.length !== 3 ||
          pause.correct === null ||
          pause.correct < 0 ||
          pause.correct > 2)
      ) {
        add(
          'pause_closed_incomplete',
          at,
          'pause.options',
          'una pausa chiusa ha tre opzioni e quella giusta.',
        );
      }
      if (pause.kind === 'open' && pause.options.length > 0) {
        add(
          'pause_open_with_options',
          at,
          'pause.options',
          'una pausa aperta non ha opzioni: si risponde a voce o sul foglio.',
        );
      }
      if (
        pause.competence !== null &&
        rules.competences.length > 0 &&
        !isKnown(rules.competences, pause.competence)
      ) {
        add(
          'pause_competence_unknown',
          at,
          'pause.competence',
          `la competenza «${pause.competence}» non è fra quelle del preset.`,
        );
      }
    }

    const game = slide.game;
    if (game) {
      const n = slide.images.length;
      const missing = (i: number | null) => i !== null && (i < 0 || i >= n);
      if (game.kind === 'cards') {
        for (const [k, c] of game.cards.entries()) {
          if (missing(c.image)) {
            add(
              'game_image_missing',
              at,
              `game.cards[${k}].image`,
              `la carta ${k + 1} indica un’immagine che non c’è.`,
            );
          }
        }
      } else if (game.kind === 'timeline') {
        for (const [k, t] of game.stops.entries()) {
          if (missing(t.image)) {
            add(
              'game_image_missing',
              at,
              `game.stops[${k}].image`,
              `la tappa ${k + 1} indica un’immagine che non c’è.`,
            );
          }
        }
      } else if (game.kind === 'points' && n === 0) {
        add(
          'game_image_missing',
          at,
          'images',
          'il gioco dei punti non ha l’immagine su cui metterli.',
        );
      }
    }

    // The teacher's own rules, slide by slide.
    const { personal } = rules;
    const expected = slide.card ? personal.studyChars.withCard : personal.studyChars.withoutCard;
    if (expected !== null && study.length < expected) {
      add(
        'teacher_study_short',
        at,
        'notes.study',
        `il testo di studio ha ${study.length} caratteri, tu ne vuoi circa ${expected}.`,
      );
    }
    if (personal.pagesRequired && !slide.notes.pages.trim()) {
      add(
        'teacher_pages_missing',
        at,
        'notes.pages',
        'mancano le pagine del libro (se l’argomento non c’è, scrivi «Non è sul libro»).',
      );
    }
  }

  // Counts of the whole presentation.
  if (measure?.sectionCounts) {
    for (const section of rules.sections) {
      const of = visible.filter(({ slide }) => slide.section === section.id);
      if (section.min !== null && of.length < section.min) {
        add(
          'section_count',
          null,
          'slides',
          `La sezione «${section.label}» ha ${of.length} slide (almeno ${section.min}).`,
        );
      }
      const extra = section.max === null ? undefined : of[section.max];
      if (section.max !== null && extra) {
        add(
          'section_count',
          extra.at,
          'section',
          `la sezione «${section.label}» ha ${of.length} slide (al massimo ${section.max}).`,
        );
      }
    }
  }

  const { personal } = rules;
  if (personal.incursions !== null) {
    const n = visible.filter(({ slide }) => slide.today.trim()).length;
    if (n < personal.incursions) {
      add(
        'teacher_incursion_missing',
        null,
        'slides',
        `${n === 0 ? 'Nessuna slide ha' : `${n} slide hanno`} «Il guizzo» verso oggi: ne vuoi almeno ${personal.incursions}.`,
      );
    }
  }
  if (personal.localFirst && personal.places.length > 0) {
    const works = visible.filter(({ slide }) => slide.card);
    const local = works.filter(({ slide }) => namesPlace(slide, personal.places));
    if (works.length > 0 && local.length === 0) {
      add(
        'teacher_local_work_missing',
        null,
        'slides',
        `Nessuna opera del territorio (${personal.places.join(', ')}): se ce n’è una, dalle i minuti prima delle altre.`,
      );
    }
    const others = works.filter((w) => !local.includes(w)).map(({ slide }) => slide.minutes ?? 0);
    const most = others.length > 0 ? Math.max(...others) : 0;
    for (const { slide, at } of local) {
      if ((slide.minutes ?? 0) < most) {
        add(
          'teacher_local_work_minutes',
          at,
          'minutes',
          `è un’opera del territorio e ha ${slide.minutes ?? 0} minuti, meno delle altre (${most}): dalle i minuti prima.`,
        );
      }
    }
  }

  return out;
}

export interface FileCheck {
  /** The presentation, when the file could be read. */
  deck: LessonDeck | null;
  checks: DeckCheck[];
}

/**
 * Reads a file (its text or the JSON) and checks it. A broken file is one finding, `file_invalid`, with
 * the place of the mistake as `field` when the reader gives it; the warnings of the migration are advice.
 */
export function checkFile(input: unknown, rules: LessonRules): FileCheck {
  const read = fromFile(input);
  if (!read.ok) {
    const place = /^([A-Za-z_][\w.[\]]*): /.exec(read.error);
    return {
      deck: null,
      checks: [
        {
          code: 'file_invalid',
          severity: 'needed_to_publish',
          slideId: null,
          field: place?.[1] ?? null,
          message: read.error,
        },
      ],
    };
  }
  const migrated: DeckCheck[] =
    rules.checks.file_migrated === 'off'
      ? []
      : read.warnings.map((message) => ({
          code: 'file_migrated',
          severity: 'advice',
          slideId: null,
          field: null,
          message,
        }));
  return { deck: read.deck, checks: [...migrated, ...checkDeck(read.deck, rules)] };
}

function outside(n: number, min: number | null, max: number | null): boolean {
  return (min !== null && n < min) || (max !== null && n > max);
}

function range(min: number | null, max: number | null): string {
  if (min !== null && max !== null) return min === max ? `${min}` : `da ${min} a ${max}`;
  if (min !== null) return `almeno ${min}`;
  if (max !== null) return `al massimo ${max}`;
  return 'quante vuoi';
}

function namesPlace(slide: Slide, places: string[]): boolean {
  const text = [slide.title, slide.text, ...Object.values(slide.card?.fields ?? {})]
    .join(' ')
    .toLowerCase();
  return places.some((p) => p.trim() && text.includes(p.trim().toLowerCase()));
}
