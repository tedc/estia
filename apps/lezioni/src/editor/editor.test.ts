import { emptyDeck, emptySlide, presetRules, type Slide, sampleDeck } from '@registro/lesson-deck';
import { serializeDocument, wrapDocument } from '@registro/tool-kit';
import { describe, expect, it } from 'vitest';
import { newImage } from './edit';
import { fieldCandidates, fieldId } from './fields';
import { lessonFile, readLessonText } from './lesson-file';
import { rhythmStrip, timeBar } from './rhythm';
import { SEVERITY_WORDS, toFix } from './to-fix';

describe('field ids, shared by the controls and «Da sistemare»', () => {
  it('turns a path of the file into an id', () => {
    expect(fieldId(null, 'title')).toBe('f-deck-title');
    expect(fieldId('s3', 'images[1].basis')).toBe('f-s3-images-1-basis');
    expect(fieldId('s3', 'card.fields.author')).toBe('f-s3-card-fields-author');
    expect(fieldId('s3', 'card.fields.dove è')).toBe('f-s3-card-fields-dove__');
  });

  it('tries the field, then what holds it, then the title', () => {
    expect(fieldCandidates('s3', 'images[1].basis')).toEqual([
      'f-s3-images-1-basis',
      'f-s3-images-1',
      'f-s3-images',
      'f-s3-title',
    ]);
    expect(fieldCandidates(null, 'slides')).toEqual(['f-deck-slides', 'f-deck-title']);
    expect(fieldCandidates('s1', null)).toEqual(['f-s1-title']);
  });

  it('every field a check names on the sample lessons has a candidate', () => {
    const deck = sampleDeck();
    (deck.slides[0] as Slide).images.push(newImage());
    for (const check of toFix(deck, presetRules('storia-arte')).items)
      expect(fieldCandidates(check.slideId, check.field).length).toBeGreaterThan(0);
  });
});

describe('the lesson file of the editor', () => {
  it('saves and opens again the same presentation, in the envelope of the tools', () => {
    const deck = sampleDeck();
    const text = serializeDocument(wrapDocument(lessonFile, deck));
    const read = readLessonText(text);
    expect(read.ok && read.deck).toEqual(deck);
    expect(lessonFile.parse(JSON.parse(text).data)).toEqual(deck);
  });

  it('opens a presentation alone too (an agent’s, arthistory’s), and refuses another tool', () => {
    const read = readLessonText(JSON.stringify(sampleDeck()));
    expect(read.ok).toBe(true);
    const other = readLessonText(
      JSON.stringify({ format: 'estia-tool', tool: 'timetable', version: 1, data: {} }),
    );
    expect(other).toEqual({ ok: false, error: expect.stringContaining('altro strumento') });
    expect(readLessonText('{').ok).toBe(false);
    expect(lessonFile.parse({ format: 99 })).toBeNull();
  });
});

describe('the time bar', () => {
  const rules = presetRules('generic');
  const withMinutes = (...minutes: (number | null)[]) => ({
    ...emptyDeck(),
    slides: minutes.map((m, k) => ({ ...emptySlide(`s${k + 1}`), minutes: m })),
  });

  it('says in words whether the lesson is within the measure of its kind', () => {
    expect(timeBar(withMinutes(20, 20), rules)).toMatchObject({
      minutes: 40,
      state: 'within',
      words: '40 minuti su 30–55: nei tempi.',
    });
    expect(timeBar(withMinutes(10, null), rules).words).toBe(
      '10 minuti su 30–55: mancano 20 minuti.',
    );
    const long = timeBar(withMinutes(40, 20), rules);
    expect(long).toMatchObject({ state: 'long', ratio: 1 });
    expect(long.words).toBe('60 minuti su 30–55: 5 minuti oltre.');
    expect(timeBar({ ...withMinutes(10), kind: 'rapid' }, rules).state).toBe('within');
  });

  it('counts only the slides shown', () => {
    const deck = withMinutes(30, 30);
    (deck.slides[1] as Slide).hidden = true;
    expect(timeBar(deck, rules).minutes).toBe(30);
  });
});

describe('the rhythm strip', () => {
  const rules = presetRules('generic');
  it('names the move of every slide shown and marks in words a run of passive moves too long', () => {
    const moves = ['ask', 'explain', 'video', 'explain', 'activity', null];
    const deck = {
      ...emptyDeck(),
      slides: moves.map((move, k) => ({ ...emptySlide(`s${k + 1}`), move, minutes: 5 })),
    };
    (deck.slides[4] as Slide).hidden = true;
    const rhythm = rhythmStrip(deck, rules);
    expect(rhythm.cells.map((c) => c.position)).toEqual([1, 2, 3, 4, 6]);
    expect(rhythm.cells.map((c) => c.register)).toEqual([
      'active',
      'passive',
      'passive',
      'passive',
      null,
    ]);
    expect(rhythm.cells.map((c) => c.move)).toEqual([
      'Domando',
      'Espongo',
      'Video',
      'Espongo',
      'senza mossa',
    ]);
    expect(rhythm.cells.map((c) => c.overStreak)).toEqual([false, true, true, true, false]);
    expect(rhythm.warnings).toEqual([
      'Slide 2–4: tre mosse passive di fila (al più 2): spezza con una domanda o un’attività.',
    ]);
  });
});

describe('«Da sistemare»', () => {
  it('puts first what stops publishing, in words, and an image without licence still saves', () => {
    const deck = sampleDeck();
    (deck.slides[1] as Slide).images.push({ ...newImage(), caption: 'Un disegno', ref: 'x' });
    const fix = toFix(deck, presetRules(deck.preset));
    expect(fix.items[0]).toMatchObject({
      severity: 'needed_to_publish',
      slideId: deck.slides[1]?.id,
    });
    const fields = fix.items.filter((c) => c.severity === 'needed_to_publish').map((c) => c.field);
    expect(fields).toEqual(expect.arrayContaining(['images[1].licence', 'images[1].basis']));
    expect(fix.summary).toMatch(/^Da sistemare: 2 servono per pubblicare/);
    expect(SEVERITY_WORDS.needed_to_publish).toBe('Serve per pubblicare');
    // Saving does not look at the checks: the envelope takes the deck as it is.
    expect(readLessonText(serializeDocument(wrapDocument(lessonFile, deck))).ok).toBe(true);
  });

  it('says when nothing is left', () => {
    const fix = toFix(sampleDeck(), {
      ...presetRules('generic'),
      checks: Object.fromEntries(
        toFix(sampleDeck(), presetRules('generic')).items.map((c) => [c.code, 'off'] as const),
      ),
    });
    expect(fix.summary).toBe('Niente da sistemare.');
  });
});
