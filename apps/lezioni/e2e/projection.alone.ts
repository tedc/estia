import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { initialPresenterState, type PresenterState, reducePresenter } from '@registro/lesson-deck';
import { wallDeck } from '../src/canvas/wall';
import { demoDeck } from '../src/demo';

/**
 * LEZ-8: the canvas and the projection, alone (static site, no register). The preview draws every slide
 * as the wall does; the projection waits for the Regia, shows what the Regia sends (a page of the same
 * origin plays the Regia on the channel), asks with its keys and controls and never decides; the answer
 * of a pause appears only when the Regia reveals it. Accessible at every step (axe, WCAG 2.1 AA), in
 * the three themes.
 */
async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    serious.map(
      (v) =>
        `${v.id}: ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(', ')}`,
    ),
  ).toEqual([]);
}

const source = demoDeck();
const deck = wallDeck(source);
const CHANNEL = 'estia-lezioni:e2e';

/** A page of the same origin that plays the Regia: sends on the channel, records what the wall asks. */
async function openRegia(page: Page): Promise<void> {
  await page.goto('/aiuto/');
  await page.evaluate((name) => {
    const w = window as unknown as { regia: BroadcastChannel; heard: unknown[] };
    w.heard = [];
    w.regia = new BroadcastChannel(name);
    w.regia.onmessage = (e) => w.heard.push(e.data);
  }, CHANNEL);
}

/** Opens (or reloads) the projection and waits until it is on the channel: it says «chiedo». */
async function openProjector(page: Page, regia: Page, reload = false): Promise<void> {
  await clearRequests(regia);
  if (reload) await page.reload();
  else await page.goto('/proiezione/?c=e2e');
  await expect.poll(() => requests(regia)).toContainEqual({ type: 'ask' });
}

async function send(regia: Page, message: unknown): Promise<void> {
  await regia.evaluate((m) => {
    (window as unknown as { regia: BroadcastChannel }).regia.postMessage(m);
  }, message);
}

async function sendState(regia: Page, state: PresenterState): Promise<void> {
  await send(regia, { type: 'state', state });
}

/** What the wall asked, without the heartbeat. */
async function requests(regia: Page): Promise<unknown[]> {
  const heard = await regia.evaluate(() => (window as unknown as { heard: unknown[] }).heard);
  return heard.filter((m) => (m as { type: string }).type !== 'present');
}

async function clearRequests(regia: Page): Promise<void> {
  await regia.evaluate(() => {
    (window as unknown as { heard: unknown[] }).heard = [];
  });
}

/** The smallest font size drawn on the canvas, in canvas pixels (the transform does not change it). */
async function smallestFont(page: Page, scope: string): Promise<number> {
  return page.evaluate((sel) => {
    const sizes = [...document.querySelectorAll(`${sel} .wall-canvas *`)]
      .filter((el) =>
        [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== ''),
      )
      .map((el) => Number.parseFloat(getComputedStyle(el).fontSize));
    return Math.min(...sizes);
  }, scope);
}

test('the preview draws every slide as the wall, and says «Troppo lunga» in words', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Anteprima della tela', level: 1 })).toBeVisible();
  const long = page.locator('figure', { hasText: 'Una slide troppo lunga, apposta' }).first();
  await expect(long.getByText('Troppo lunga: anche al carattere minimo non entra.')).toBeVisible();
  await expect(long).toHaveAttribute('data-overflow', 'true');
  // The slides that fit say nothing.
  await expect(page.getByText('Troppo lunga:', { exact: false })).toHaveCount(1);
  expect(await smallestFont(page, '.thumbnail')).toBeGreaterThanOrEqual(22);
  await expectAccessible(page);
  for (const theme of ['Chiara', 'Alto contrasto']) {
    await page.getByRole('button', { name: theme, exact: true }).click();
    await expect(page.getByRole('button', { name: theme, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expectAccessible(page);
  }
});

test('the projection waits for the Regia, shows what it sends, and only asks', async ({
  page,
  context,
}) => {
  const regia = await context.newPage();
  await openRegia(regia);

  await openProjector(page, regia);
  await expect(page.getByRole('status')).toContainText('In attesa della Regia.');
  await expect(page.getByRole('status')).toContainText('per lo schermo intero');
  await expectAccessible(page);

  let state = initialPresenterState(source);
  await send(regia, { type: 'deck', deck, theme: 'lavagna' });
  await sendState(regia, state);
  await expect(page.getByRole('heading', { name: 'Che cosa si vede per primo?' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveCount(0);
  // The notes never reach the wall.
  await expect(page.getByText('Testo di studio')).toHaveCount(0);
  await expectAccessible(page);

  // Its keys ask the Regia; nothing moves until the Regia answers with the state.
  await clearRequests(regia);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => requests(regia)).toEqual([{ type: 'go', delta: 1 }]);
  await expect(page.getByRole('heading', { name: 'Che cosa si vede per primo?' })).toBeVisible();
  state = reducePresenter(state, { type: 'go', delta: 1 }, source);
  await sendState(regia, state);
  await expect(page.getByRole('heading', { name: 'La facciata a capanna' })).toBeVisible();
  // The card on the wall: the fields of the template, not the description of the handout.
  await expect(page.getByText('Maestranze inventate', { exact: false })).toBeVisible();
  await expect(page.getByText('Descrizione per la dispensa')).toHaveCount(0);
  // No credits under the pictures.
  await expect(page.getByText('Disegno inventato')).toHaveCount(0);

  // The controls on the wall ask too.
  await clearRequests(regia);
  await page.mouse.move(600, 400);
  await expect(page.getByRole('navigation', { name: 'Comandi del muro' })).toHaveCSS(
    'opacity',
    '1',
  );
  await expectAccessible(page);
  await page.getByRole('button', { name: 'A+: testo più grande' }).click();
  await expect.poll(() => requests(regia)).toEqual([{ type: 'scale', delta: 0.1 }]);

  // The thumbnail has the same measures as the wall: the same canvas, laid out the same.
  const onWall = await page.locator('.wall-title').evaluate((el) => {
    const e = el as HTMLElement;
    return [e.offsetWidth, e.offsetHeight, getComputedStyle(e).fontSize];
  });
  const preview = await context.newPage();
  await preview.goto('/');
  const inThumb = await preview
    .locator('figure', { hasText: 'Slide 2: La facciata a capanna' })
    .first()
    .locator('.wall-title')
    .evaluate((el) => {
      const e = el as HTMLElement;
      return [e.offsetWidth, e.offsetHeight, getComputedStyle(e).fontSize];
    });
  expect(inThumb).toEqual(onWall);
  await preview.close();
});

test('the keys act only while the projection has the focus, and the single ones turn off', async ({
  page,
  context,
}) => {
  const regia = await context.newPage();
  await openRegia(regia);
  await openProjector(page, regia);
  const state = initialPresenterState(source);
  await send(regia, { type: 'deck', deck, theme: 'chiara' });
  await sendState(regia, state);
  await expect(page.getByRole('heading', { name: 'Che cosa si vede per primo?' })).toBeVisible();

  // Without the focus on the projection, no key asks anything.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await clearRequests(regia);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('i');
  await page.waitForTimeout(300);
  expect(await requests(regia)).toEqual([]);

  // The projection takes the focus back with a click; ? lists the keys.
  await page.mouse.click(640, 360);
  await page.keyboard.press('?');
  const help = page.getByRole('dialog', { name: 'Tasti della proiezione' });
  await expect(help).toBeVisible();
  await expect(help.getByRole('cell', { name: 'Spazio' })).toBeVisible();
  await expect(help.getByRole('cell', { name: 'F', exact: true })).toBeVisible();
  await expectAccessible(page);
  // Inside the dialog the keys are the dialog's.
  await clearRequests(regia);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);
  expect(await requests(regia)).toEqual([]);
  await help.getByRole('checkbox', { name: /Tasti di un solo carattere/ }).uncheck();
  await expect(help.getByText('(spento)').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);

  // Off: I and Spazio do nothing, the arrows still ask.
  await page.mouse.click(640, 360);
  await page.keyboard.press('i');
  await page.keyboard.press(' ');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => requests(regia)).toEqual([{ type: 'go', delta: 1 }]);
  // The choice stays for the next time.
  await openProjector(page, regia, true);
  await send(regia, { type: 'deck', deck, theme: 'chiara' });
  await sendState(regia, state);
  await expect(page.getByRole('heading', { name: 'Che cosa si vede per primo?' })).toBeVisible();
  await clearRequests(regia);
  await page.keyboard.press('i');
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => requests(regia)).toEqual([{ type: 'go', delta: -1 }]);
});

test('the pause shows its answer only when the Regia reveals it, in every theme', async ({
  page,
  context,
}) => {
  const regia = await context.newPage();
  await openRegia(regia);
  await openProjector(page, regia);
  let state = reducePresenter(
    initialPresenterState(source),
    { type: 'goTo', slideId: 'pausa' },
    source,
  );

  for (const theme of ['lavagna', 'chiara', 'alto-contrasto']) {
    await send(regia, { type: 'deck', deck, theme });
    state = reducePresenter(state, { type: 'pause', phase: 'off' }, source);
    await sendState(regia, state);
    await expect(page.getByRole('heading', { name: 'Una domanda' })).toBeVisible();
    await expect(page.getByText('Che cosa sta sopra il portale?')).toHaveCount(0);

    state = reducePresenter(state, { type: 'pause' }, source);
    await sendState(regia, state);
    await expect(
      page.getByRole('heading', { name: 'Che cosa sta sopra il portale?' }),
    ).toBeVisible();
    await expect(page.getByText('Il campanile')).toBeVisible();
    await expect(page.getByText('Il rosone: una finestra rotonda', { exact: false })).toHaveCount(
      0,
    );
    await expect(page.getByText('giusta')).toHaveCount(0);
    expect(await smallestFont(page, '.projector')).toBeGreaterThanOrEqual(22);
    await expectAccessible(page);

    state = reducePresenter(state, { type: 'pause' }, source);
    await sendState(regia, state);
    await expect(page.getByText('Il rosone: una finestra rotonda', { exact: false })).toBeVisible();
    // The right option says it in words.
    await expect(page.locator('.wall-option-right')).toContainText('Il rosone');
    await expect(page.locator('.wall-option-right')).toContainText('giusta');
    expect(await smallestFont(page, '.projector')).toBeGreaterThanOrEqual(22);
    await expectAccessible(page);
  }
});

test('a slide too long stays at the minimum on the wall; enlarged it scrolls; black is black', async ({
  page,
  context,
}) => {
  const regia = await context.newPage();
  await openRegia(regia);
  await openProjector(page, regia);
  let state = reducePresenter(
    initialPresenterState(source),
    { type: 'goTo', slideId: 'troppo-lunga' },
    source,
  );
  await send(regia, { type: 'deck', deck, theme: 'alto-contrasto' });
  await sendState(regia, state);
  const canvas = page.locator('.projector .wall-canvas');
  await expect(canvas).toHaveAttribute('data-overflow', 'true');
  expect(await smallestFont(page, '.projector')).toBe(22);
  await expectAccessible(page);

  state = reducePresenter(state, { type: 'scale', delta: 0.3 }, source);
  await sendState(regia, state);
  await expect(canvas).toHaveAttribute('data-scrolls', 'true');
  await expect(canvas).not.toHaveAttribute('data-overflow', 'true');
  const scrolling = page.getByRole('region', { name: 'Testo della slide, scorre' });
  await scrolling.focus();
  await clearRequests(regia);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => scrolling.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  expect(await requests(regia)).toEqual([]);
  await expectAccessible(page);

  state = reducePresenter(state, { type: 'black' }, source);
  await sendState(regia, state);
  await expect(page.locator('.projector-black')).toBeVisible();
  await expect(page.locator('.wall-canvas')).toHaveCount(0);

  // The Regia closes: the wall says so.
  await send(regia, { type: 'close' });
  await expect(page.getByRole('status')).toContainText('La Regia è chiusa');
});
