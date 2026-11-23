import { describe, expect, it } from 'vitest';
import {
  emptyDeck,
  emptySlide,
  type FromProjector,
  type FromRegia,
  HEARTBEAT_MS,
  initialPresenterState,
  type LessonDeck,
  linkStatus,
  type PresenterState,
  parseFromProjector,
  parseFromRegia,
  projectorReceive,
  reducePresenter,
  regiaReceive,
  SCALE_MAX,
  SCALE_MIN,
  SILENCE_MS,
  type Slide,
} from './index';

const image = (ref: string) => ({
  source: 'commons',
  ref,
  caption: ref,
  pickedBy: null,
  licence: 'public_domain',
  basis: 'licence',
  origin: null,
  author: '',
  attribution: '',
  citation: '',
});

/** An invented deck: s2 hidden, s3 with two cards, s4 a timeline, s5 an image, two details
 * and a closed pause. */
function deck(): LessonDeck {
  const s = (id: string, over: Partial<Slide> = {}): Slide => ({
    ...emptySlide(id),
    title: id,
    ...over,
  });
  return {
    ...emptyDeck(),
    title: 'Prova',
    slides: [
      s('s1'),
      s('s2', { hidden: true }),
      s('s3', {
        images: [image('a.jpg'), image('b.jpg')],
        game: {
          kind: 'cards',
          question: 'Quale?',
          vote: true,
          cards: [
            { image: 0, label: 'A', title: 'Prima', text: '', tone: 'neutral' },
            { image: 1, label: 'B', title: 'Seconda', text: '', tone: 'gold' },
          ],
        },
      }),
      s('s4', {
        game: {
          kind: 'timeline',
          question: 'Quando?',
          stops: [
            { year: '1400', title: 'Uno', text: '', image: null, row: 'above' },
            { year: '1450', title: 'Due', text: '', image: null, row: 'below' },
            { year: '1500', title: 'Tre', text: '', image: null, row: null },
          ],
        },
      }),
      s('s5', {
        images: [image('c.jpg'), image('d.jpg'), image('e.jpg')],
        pause: {
          kind: 'closed',
          question: 'Quale?',
          options: ['Una', 'Due', 'Tre'],
          correct: 1,
          answer: 'Due, perché è inventata.',
          competence: null,
        },
      }),
      s('s6', { hidden: true }),
    ],
  };
}

const at = (
  state: PresenterState,
  slideId: string,
  over: Partial<PresenterState> = {},
): PresenterState => ({
  ...state,
  slideId,
  ...over,
});

describe('reducePresenter', () => {
  const d = deck();
  const start = initialPresenterState(d);

  it('starts on the first slide that is not hidden, with nothing open', () => {
    expect(start).toEqual({
      index: 0,
      slideId: 's1',
      black: false,
      scale: 1,
      zoom: 0,
      game: { revealed: [], votes: [] },
      pause: 'off',
    });
    const hiddenFirst = deck();
    hiddenFirst.slides[0] = { ...emptySlide('s0'), hidden: true };
    expect(initialPresenterState(hiddenFirst).slideId).toBe('s3');
  });

  it('moves slide by slide and skips the hidden ones', () => {
    const next = reducePresenter(start, { type: 'go', delta: 1 }, d);
    expect(next).toMatchObject({ index: 1, slideId: 's3' });
    expect(reducePresenter(next, { type: 'go', delta: 2 }, d)).toMatchObject({
      index: 3,
      slideId: 's5',
    });
    expect(reducePresenter(next, { type: 'go', delta: -1 }, d)).toMatchObject({
      index: 0,
      slideId: 's1',
    });
  });

  it('stops at the first and the last slide', () => {
    expect(reducePresenter(start, { type: 'go', delta: -1 }, d)).toBe(start);
    const last = reducePresenter(start, { type: 'go', delta: 99 }, d);
    expect(last).toMatchObject({ index: 3, slideId: 's5' });
    expect(reducePresenter(last, { type: 'go', delta: 1 }, d)).toBe(last);
  });

  it('goes to a slide by id, and from a hidden one to the next shown', () => {
    expect(reducePresenter(start, { type: 'goTo', slideId: 's4' }, d)).toMatchObject({
      index: 2,
      slideId: 's4',
    });
    expect(reducePresenter(start, { type: 'goTo', slideId: 's2' }, d)).toMatchObject({
      slideId: 's3',
    });
    expect(reducePresenter(start, { type: 'goTo', slideId: 's6' }, d)).toMatchObject({
      slideId: 's5',
    });
    expect(reducePresenter(start, { type: 'goTo', slideId: 'nope' }, d)).toBe(start);
  });

  it('turns the wall black and back', () => {
    const black = reducePresenter(start, { type: 'black' }, d);
    expect(black.black).toBe(true);
    expect(reducePresenter(black, { type: 'black' }, d).black).toBe(false);
    expect(reducePresenter(black, { type: 'black', on: true }, d).black).toBe(true);
  });

  it('keeps the text size between 0.7 and 1.8, in steps of a tenth', () => {
    expect(reducePresenter(start, { type: 'scale', delta: 0.1 }, d).scale).toBe(1.1);
    let small = start;
    for (let i = 0; i < 10; i += 1)
      small = reducePresenter(small, { type: 'scale', delta: -0.1 }, d);
    expect(small.scale).toBe(SCALE_MIN);
    expect(SCALE_MIN).toBe(0.7);
    let big = start;
    for (let i = 0; i < 20; i += 1) big = reducePresenter(big, { type: 'scale', delta: 0.1 }, d);
    expect(big.scale).toBe(SCALE_MAX);
    expect(SCALE_MAX).toBe(1.8);
  });

  it('zooms on the image and turns through the details, then back to the slide', () => {
    const s5 = at(start, 's5', { index: 3 });
    const zooms: number[] = [];
    let state = s5;
    for (let i = 0; i < 5; i += 1) {
      state = reducePresenter(state, { type: 'zoomNext' }, d);
      zooms.push(state.zoom);
    }
    expect(zooms).toEqual([1, 2, 3, 0, 1]);
    expect(reducePresenter(s5, { type: 'zoom', which: 2 }, d).zoom).toBe(2);
    expect(reducePresenter(s5, { type: 'zoom', which: 9 }, d).zoom).toBe(0);
    expect(reducePresenter(start, { type: 'zoomNext' }, d).zoom).toBe(0);
  });

  it('turns cards, all of them, and counts the hands', () => {
    const s3 = reducePresenter(start, { type: 'goTo', slideId: 's3' }, d);
    const one = reducePresenter(s3, { type: 'reveal', which: 1 }, d);
    expect(one.game.revealed).toEqual([1]);
    expect(reducePresenter(one, { type: 'reveal', which: 1 }, d).game.revealed).toEqual([]);
    expect(reducePresenter(one, { type: 'reveal', which: 5 }, d)).toBe(one);
    const all = reducePresenter(one, { type: 'revealAll' }, d);
    expect(all.game.revealed).toEqual([0, 1]);
    expect(reducePresenter(all, { type: 'revealAll' }, d).game.revealed).toEqual([]);
    const voted = reducePresenter(
      reducePresenter(s3, { type: 'vote', which: 0, delta: 1 }, d),
      {
        type: 'vote',
        which: 0,
        delta: 1,
      },
      d,
    );
    expect(voted.game.votes).toEqual([2, 0]);
    expect(reducePresenter(voted, { type: 'vote', which: 0, delta: -5 }, d).game.votes).toEqual([
      0, 0,
    ]);
    // A slide without a game has nothing to turn.
    expect(reducePresenter(start, { type: 'reveal', which: 0 }, d)).toBe(start);
  });

  it('every change of slide resets zoom and game; the timeline starts with its first stop shown', () => {
    const s3 = reducePresenter(start, { type: 'goTo', slideId: 's3' }, d);
    const busy = reducePresenter(
      reducePresenter(s3, { type: 'zoom', which: 1 }, d),
      { type: 'revealAll' },
      d,
    );
    const s4 = reducePresenter(busy, { type: 'go', delta: 1 }, d);
    expect(s4).toMatchObject({ slideId: 's4', zoom: 0, game: { revealed: [0], votes: [] } });
    const back = reducePresenter(s4, { type: 'go', delta: -1 }, d);
    expect(back).toMatchObject({ slideId: 's3', zoom: 0, game: { revealed: [], votes: [] } });
    // Black and text size are of the room, not of the slide: they stay.
    const room = reducePresenter(
      reducePresenter(s3, { type: 'black' }, d),
      { type: 'scale', delta: 0.2 },
      d,
    );
    expect(reducePresenter(room, { type: 'go', delta: 1 }, d)).toMatchObject({
      black: true,
      scale: 1.2,
    });
  });

  it('follows its slide when the deck changes under it', () => {
    const s4 = reducePresenter(start, { type: 'goTo', slideId: 's4' }, d);
    const edited = deck();
    edited.slides.splice(0, 0, { ...emptySlide('s0'), title: 'Nuova' });
    expect(reducePresenter(s4, { type: 'sync' }, edited)).toMatchObject({
      index: 3,
      slideId: 's4',
    });
    const removed = deck();
    removed.slides = removed.slides.filter((s) => s.id !== 's4');
    expect(reducePresenter(s4, { type: 'sync' }, removed)).toMatchObject({
      index: 2,
      slideId: 's5',
      zoom: 0,
    });
  });

  it('an edit before its slide keeps the zoom and the cards turned', () => {
    let s3 = reducePresenter(start, { type: 'goTo', slideId: 's3' }, d);
    s3 = reducePresenter(s3, { type: 'reveal', which: 1 }, d);
    s3 = reducePresenter(s3, { type: 'zoom', which: 2 }, d);
    const edited = deck();
    edited.slides.splice(0, 0, { ...emptySlide('s0'), title: 'Nuova' });
    expect(reducePresenter(s3, { type: 'sync' }, edited)).toMatchObject({
      index: 2,
      slideId: 's3',
      zoom: 2,
      game: { revealed: [1] },
    });
    // Its own images went down to one: the zoom stays inside them.
    const fewer = deck();
    (fewer.slides[2] as Slide).images.splice(1, 1);
    expect(reducePresenter(s3, { type: 'sync' }, fewer)).toMatchObject({ slideId: 's3', zoom: 0 });
  });

  it('the pause goes from the slide to the question, then the answer, only when the Regia says so', () => {
    const s5 = reducePresenter(start, { type: 'goTo', slideId: 's5' }, d);
    expect(s5.pause).toBe('off');
    const question = reducePresenter(s5, { type: 'pause' }, d);
    expect(question.pause).toBe('question');
    const answer = reducePresenter(question, { type: 'pause' }, d);
    expect(answer.pause).toBe('answer');
    expect(reducePresenter(answer, { type: 'pause' }, d).pause).toBe('off');
    expect(reducePresenter(s5, { type: 'pause', phase: 'answer' }, d).pause).toBe('answer');
    expect(reducePresenter(answer, { type: 'pause', phase: 'answer' }, d)).toBe(answer);
    // Zoom does not hide it; another slide does, and coming back finds the slide, not the answer.
    expect(reducePresenter(answer, { type: 'zoom', which: 1 }, d).pause).toBe('answer');
    const away = reducePresenter(answer, { type: 'go', delta: -1 }, d);
    expect(away.pause).toBe('off');
    expect(reducePresenter(away, { type: 'go', delta: 1 }, d)).toMatchObject({
      slideId: 's5',
      pause: 'off',
    });
    // A slide without a pause has none to show.
    expect(reducePresenter(start, { type: 'pause' }, d)).toBe(start);
    // An edit before the slide keeps the phase; a deck where the pause went away goes back to the slide.
    const edited = deck();
    edited.slides.splice(0, 0, { ...emptySlide('s0'), title: 'Nuova' });
    expect(reducePresenter(answer, { type: 'sync' }, edited)).toMatchObject({ pause: 'answer' });
    const noPause = deck();
    (noPause.slides[4] as Slide).pause = null;
    expect(reducePresenter(answer, { type: 'sync' }, noPause)).toMatchObject({
      slideId: 's5',
      pause: 'off',
    });
    // The wall cannot reveal it: no request of the projector does.
    expect(parseFromProjector({ type: 'pause' })).toBeNull();
  });

  it('a deck with no slide shown has no slide', () => {
    const empty = emptyDeck();
    const state = initialPresenterState(empty);
    expect(state).toMatchObject({ index: 0, slideId: null });
    expect(reducePresenter(state, { type: 'go', delta: 1 }, empty)).toBe(state);
  });

  it('does not change the state it reads', () => {
    const before = JSON.stringify(start);
    reducePresenter(start, { type: 'go', delta: 1 }, d);
    reducePresenter(start, { type: 'revealAll' }, d);
    expect(JSON.stringify(start)).toBe(before);
  });
});

describe('Regia and projector', () => {
  const d = deck();

  it('a request from the projector is a proposal: nothing moves until the Regia applies it', () => {
    const regiaState = initialPresenterState(d);
    let projector = projectorReceive(null, { type: 'state', state: regiaState });
    const request: FromProjector = { type: 'go', delta: 1 };
    // The projector only asks: its view stays where the Regia put it.
    expect(projector.state).toEqual(regiaState);

    const received = regiaReceive(request);
    expect(received.proposal).toEqual({ type: 'go', delta: 1 });
    expect(received.reply).toBe(false);
    // The Regia applies it (or not), then sends the state: only then the wall moves.
    const applied = reducePresenter(regiaState, received.proposal ?? { type: 'sync' }, d);
    expect(projector.state).toEqual(regiaState);
    projector = projectorReceive(projector, { type: 'state', state: applied });
    expect(projector.state?.slideId).toBe('s3');
  });

  it('turns every projector request into its proposal', () => {
    const cases: [FromProjector, unknown][] = [
      [
        { type: 'go', delta: -1 },
        { type: 'go', delta: -1 },
      ],
      [
        { type: 'scale', delta: 0.1 },
        { type: 'scale', delta: 0.1 },
      ],
      [
        { type: 'zoom', which: 2 },
        { type: 'zoom', which: 2 },
      ],
      [
        { type: 'reveal', which: 1 },
        { type: 'reveal', which: 1 },
      ],
      [{ type: 'ask' }, null],
      [{ type: 'present' }, null],
      [{ type: 'close' }, null],
    ];
    for (const [message, proposal] of cases)
      expect(regiaReceive(message).proposal).toEqual(proposal);
  });

  it('«chiedo» asks for the state, «presente» is the heartbeat, «chiudo» says the projector left', () => {
    expect(regiaReceive({ type: 'ask' })).toEqual({ proposal: null, reply: true, beat: 'alive' });
    expect(regiaReceive({ type: 'present' })).toEqual({
      proposal: null,
      reply: false,
      beat: 'alive',
    });
    expect(regiaReceive({ type: 'close' })).toEqual({ proposal: null, reply: false, beat: 'gone' });
    expect(regiaReceive({ type: 'go', delta: 1 }).beat).toBe('alive');
  });

  it('the projector waits for the Regia, and knows when it closes', () => {
    const waiting = projectorReceive(null, null);
    expect(waiting).toEqual({ state: null, regia: 'waiting' });
    const shown = projectorReceive(waiting, { type: 'state', state: initialPresenterState(d) });
    expect(shown.regia).toBe('connected');
    const closed = projectorReceive(shown, { type: 'close' } satisfies FromRegia);
    expect(closed).toEqual({ state: shown.state, regia: 'closed' });
  });

  it('the heartbeat says connected or off, with declared thresholds', () => {
    expect(HEARTBEAT_MS).toBe(2500);
    expect(SILENCE_MS).toBe(7000);
    expect(linkStatus(null, 10_000)).toBe('off');
    expect(linkStatus(10_000, 10_000 + HEARTBEAT_MS)).toBe('connected');
    expect(linkStatus(10_000, 10_000 + SILENCE_MS)).toBe('connected');
    expect(linkStatus(10_000, 10_000 + SILENCE_MS + 1)).toBe('off');
    expect(linkStatus(10_000, 12_001, { silenceMs: 2000 })).toBe('off');
  });

  it('reads only well-formed messages from the channel', () => {
    expect(parseFromProjector({ type: 'go', delta: 1 })).toEqual({ type: 'go', delta: 1 });
    expect(parseFromProjector({ type: 'ask' })).toEqual({ type: 'ask' });
    expect(parseFromProjector({ type: 'go', delta: 'x' })).toBeNull();
    expect(parseFromProjector({ type: 'go', delta: Number.NaN })).toBeNull();
    expect(parseFromProjector({ type: 'zoom', which: 1.5 })).toBeNull();
    expect(parseFromProjector({ type: 'state', state: {} })).toBeNull();
    expect(parseFromProjector('go')).toBeNull();
    expect(parseFromProjector(null)).toBeNull();
    const state = initialPresenterState(d);
    expect(parseFromRegia({ type: 'state', state })).toEqual({ type: 'state', state });
    expect(parseFromRegia({ type: 'close' })).toEqual({ type: 'close' });
    expect(parseFromRegia({ type: 'state', state: { ...state, scale: 'big' } })).toBeNull();
    expect(
      parseFromRegia({ type: 'state', state: { ...state, game: { revealed: ['a'], votes: [] } } }),
    ).toBeNull();
    expect(parseFromRegia({ type: 'go', delta: 1 })).toBeNull();
    expect(parseFromRegia({ type: 'state', state: { ...state, pause: true } })).toBeNull();
    // A Regia of before the pause phases, or a phase this version does not know: never the answer.
    const { pause: _pause, ...older } = state;
    expect(parseFromRegia({ type: 'state', state: older })).toEqual({ type: 'state', state });
    expect(parseFromRegia({ type: 'state', state: { ...state, pause: 'tutto' } })).toEqual({
      type: 'state',
      state,
    });
    expect(parseFromRegia({ type: 'state', state: { ...state, pause: 'answer' } })).toMatchObject({
      state: { pause: 'answer' },
    });
    // A state sent by the Regia carries no notes: unknown keys do not pass through.
    const withNotes = parseFromRegia({ type: 'state', state: { ...state, notes: 'segreto' } });
    expect(withNotes && JSON.stringify(withNotes)).not.toContain('segreto');
  });
});
