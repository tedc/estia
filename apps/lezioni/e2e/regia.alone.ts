import { expect, type Page, test } from '@playwright/test';
import { expectAccessible } from './a11y';

/**
 * LEZ-9 and LEZ-10: the Regia alone (static site, no register), with the invented lesson. «Sul muro
 * adesso» and «Poi», the panels of the gobbo in their order, the projection it drives on the channel,
 * the keys only with the focus and never in a field, the single keys that turn off, the clocks with the
 * overrun in words, «Solo slide», A−/A+ kept per room, «Apri proiezione». Axe at every step.
 */

const REGIA = '/regia/?c=e2e-regia';

async function openRegia(page: Page) {
  await page.goto(REGIA);
  await expect(page.getByRole('heading', { name: /^Regia/, level: 1 })).toBeVisible();
  await expect(page.locator('main.regia')).toBeFocused();
}

const wallTitle = (page: Page) => page.locator('.regia-now .wall-title');
const gobbo = (page: Page) => page.locator('.regia-gobbo');

test('the Regia shows the wall now, what comes next and the gobbo in its order', async ({
  page,
}) => {
  await openRegia(page);
  await expect(wallTitle(page)).toHaveText('Che cosa si vede per primo?');
  await expect(page.getByRole('heading', { name: 'Poi', level: 2 })).toBeVisible();
  await expect(page.locator('.regia-next-move')).toContainText('La facciata a capanna');
  await expect(page.getByRole('heading', { name: 'Gobbo · solo per te' })).toBeVisible();
  // Before the first action the lesson clock waits.
  await expect(page.locator('.regia-clocks')).toContainText('parte alla prima azione');
  await expectAccessible(page);

  await page.keyboard.press('ArrowRight');
  await expect(wallTitle(page)).toHaveText('La facciata a capanna');
  await expect(page.locator('[aria-live="polite"]').first()).toHaveText(
    'Slide 2 di 4: La facciata a capanna',
  );
  const titles = await gobbo(page).locator('h3').allInnerTexts();
  expect(titles.map((t) => t.toLowerCase())).toEqual(
    [
      'Mossa: Osservazione guidata · la classe lavora',
      'Testo di studio',
      'In aula',
      'Il guizzo',
      'Sul libro',
      'Altre materie',
      'Lettura della scheda: Opera',
      'Date',
      'Approfondimenti',
      'Da far esplorare',
      'Collegamenti',
      'Se te lo chiedono',
    ].map((t) => t.toLowerCase()),
  );
  // The study text in light Markdown; V swaps it with the spoken one.
  await expect(gobbo(page).locator('.gobbo-study strong')).toHaveText('capanna');
  await page.keyboard.press('v');
  await expect(gobbo(page).getByRole('heading', { name: 'Parlato' })).toBeVisible();
  await expect(gobbo(page).getByText('Guardate in alto')).toBeVisible();
  await expect(gobbo(page).getByRole('button', { name: 'Parlato' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // The resources open in a new window; an address that is not of the web stays text.
  const resource = gobbo(page).getByRole('link', { name: /La pianta inventata/ });
  await expect(resource).toHaveAttribute('target', '_blank');
  await expect(gobbo(page).locator('a[href^="javascript"]')).toHaveCount(0);
  await expectAccessible(page);

  // A click on the picture of the wall acts on the wall: the zoom, with its museum label.
  await page.locator('.regia-now .wall-main-image').click();
  await expect(page.locator('.regia-now .wall-zoom')).toBeVisible();
  await expect(page.getByRole('button', { name: /Zoom \(I\): l’immagine/ })).toBeVisible();
  // I turns through the details; the label of the picture is under it.
  await page.keyboard.press('i');
  await expect(page.locator('.regia-now .wall-zoom-caption')).toHaveText('Dettaglio: il portale');
  await page.keyboard.press('Escape');
  await expect(page.locator('.regia-now .wall-zoom')).toHaveCount(0);
  // The focus comes back to the Regia, so the keys keep working.
  await expect(page.locator('main.regia')).toBeFocused();

  // The last slide: the red thread and the homework.
  await page.keyboard.press('End');
  await expect(wallTitle(page)).toHaveText('Una slide troppo lunga, apposta');
  await expect(page.getByText('Ultima slide: chiudi richiamando il filo rosso.')).toBeVisible();
  await expect(page.getByText('Prima di congedarli:')).toBeVisible();
  // The thumbnail says the slide is too long, in words.
  await expect(
    page.locator('.regia-now').getByText('Troppo lunga:', { exact: false }),
  ).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('Home');
  await expect(wallTitle(page)).toHaveText('Che cosa si vede per primo?');
});

test('the projection follows the Regia; its requests are the Regia’s to decide', async ({
  page,
  context,
}) => {
  await openRegia(page);
  await expect(page.getByText('Proiettore spento')).toBeVisible();
  const wall = await context.newPage();
  await wall.goto('/proiezione/?c=e2e-regia');
  await expect(wall.getByRole('heading', { name: 'Che cosa si vede per primo?' })).toBeVisible();
  await expect(page.getByText('Proiettore collegato')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Porta avanti la proiezione (P)' })).toBeVisible();

  await page.bringToFront();
  await page.locator('main.regia').focus();
  await page.keyboard.press('ArrowRight');
  await expect(wall.getByRole('heading', { name: 'La facciata a capanna' })).toBeVisible();
  // The notes never reach the wall.
  await expect(wall.getByText('Indica il rosone')).toHaveCount(0);
  await expect(wall.getByText('capanna ripete la forma')).toHaveCount(0);

  // The wall asks, the Regia applies.
  await wall.locator('main').focus();
  await wall.keyboard.press('ArrowRight');
  await expect(wallTitle(page)).toHaveText('Una domanda');
  await expect(wall.getByRole('heading', { name: 'Una domanda' })).toBeVisible();

  // D turns the pause on the wall: the question, then the answer.
  await page.locator('main.regia').focus();
  await page.keyboard.press('d');
  await expect(wall.getByRole('heading', { name: 'Che cosa sta sopra il portale?' })).toBeVisible();
  await expect(wall.getByText('giusta')).toHaveCount(0);
  await expect(gobbo(page).getByText('Sul muro: la domanda.')).toBeVisible();
  await page.keyboard.press('d');
  await expect(wall.locator('.wall-option-right')).toContainText('giusta');

  // B: black on the wall, and the Regia says so in words.
  await page.keyboard.press('b');
  await expect(wall.locator('.projector-black')).toBeVisible();
  await expect(page.locator('.regia-flag')).toHaveText('Schermo nero');
  await expect(page.getByRole('button', { name: 'Nero (B)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expectAccessible(page);

  // The Regia closes: the wall says so.
  await page.close();
  await expect(wall.getByRole('status')).toContainText('La Regia è chiusa');
});

test('the keys act only with the focus on the Regia, never in a field, and the single ones turn off', async ({
  page,
}) => {
  await openRegia(page);
  // Inside a field the keys are the field's.
  const room = page.getByRole('textbox', { name: 'Aula' });
  await room.click();
  await room.fill('');
  await page.keyboard.type('Aula 3 b');
  await page.keyboard.press('ArrowRight');
  await expect(room).toHaveValue('Aula 3 b');
  await expect(wallTitle(page)).toHaveText('Che cosa si vede per primo?');
  await expect(page.locator('.regia-now .projector-black, .regia-wall-black')).toHaveCount(0);

  // Without the focus on the Regia, nothing.
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('ArrowRight');
  await expect(wallTitle(page)).toHaveText('Che cosa si vede per primo?');

  // ? lists the keys; the dialog turns off the single ones; the focus comes back.
  await page.locator('.regia-gobbo h2').click();
  await page.keyboard.press('?');
  const help = page.getByRole('dialog', { name: 'Tasti della Regia' });
  await expect(help).toBeVisible();
  for (const key of ['Spazio', 'Inizio', 'Fine', 'B', 'P', 'S', 'V', 'I', 'D', '+', '−', 'Esc']) {
    await expect(help.getByRole('cell', { name: key, exact: true })).toBeVisible();
  }
  await expectAccessible(page);
  // Inside the dialog the keys are the dialog's.
  await page.keyboard.press('ArrowRight');
  await help.getByRole('checkbox', { name: /Tasti di un solo carattere/ }).uncheck();
  await expect(help.getByText('(spento)').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);
  await expect(wallTitle(page)).toHaveText('Che cosa si vede per primo?');
  // The focus is back where it was when ? opened the dialog.
  await expect(page.locator('main.regia')).toBeFocused();

  // Off: B and Spazio do nothing, the arrows still work.
  await page.locator('.regia-gobbo h2').click();
  await page.keyboard.press('b');
  await page.keyboard.press(' ');
  await expect(page.locator('.regia-flag')).toHaveCount(0);
  await expect(wallTitle(page)).toHaveText('Che cosa si vede per primo?');
  await page.keyboard.press('ArrowRight');
  await expect(wallTitle(page)).toHaveText('La facciata a capanna');
});

test('the clocks: the lesson starts at the first action, the overrun is written and said once', async ({
  page,
}) => {
  await page.clock.install();
  await openRegia(page);
  await expect(page.locator('.regia-clocks')).toContainText('parte alla prima azione');
  await page.clock.fastForward('05:00');
  // Opening the page is not the lesson.
  await expect(page.locator('.regia-clocks')).toContainText('parte alla prima azione');

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  const slide = page.locator('.regia-clock').first();
  await expect(slide).toContainText('00:00 / 3′');
  await expect(page.locator('.regia-clock').nth(1)).toContainText('/ 16′');
  await page.clock.fastForward('04:10');
  await expect(slide).toContainText('04:1');
  await expect(slide).toContainText('+2′ oltre');
  await expect(page.locator('[aria-live="polite"]').nth(1)).toHaveText(
    'Tempo della slide finito: previsti 3′.',
  );
  await expectAccessible(page);
  // A new slide: its clock from zero, the notice gone.
  await page.keyboard.press('ArrowRight');
  await expect(slide).toContainText('00:00 / 8′');
  await expect(slide).not.toContainText('oltre');
  await expect(page.locator('[aria-live="polite"]').nth(1)).toHaveText('');
});

test('«Solo slide», A−/A+ kept for the room, «Apri proiezione»', async ({ page, context }) => {
  await openRegia(page);
  // A+ for this room, and back after a reload.
  await page.getByRole('button', { name: /A\+: testo più grande/ }).click();
  await page.keyboard.press('+');
  await expect(page.locator('.regia-scale')).toContainText('120%');
  await page.reload();
  await expect(page.locator('.regia-scale')).toContainText('120%');
  // Another room has its own size.
  const room = page.getByRole('textbox', { name: 'Aula' });
  await room.fill('Laboratorio');
  await expect(page.locator('.regia-scale')).toContainText('100%');
  await room.fill('Aula');
  await expect(page.locator('.regia-scale')).toContainText('120%');

  // «Solo slide»: the Regia becomes the clean wall, without the notes.
  await page.getByRole('button', { name: 'Solo slide (S)' }).click();
  await expect(page.getByRole('heading', { name: /Solo slide/, level: 1 })).toBeAttached();
  await expect(page.locator('.regia-solo .wall-title')).toHaveText('Che cosa si vede per primo?');
  await expect(page.getByText('Gobbo · solo per te')).toHaveCount(0);
  await expect(page.getByText('Nota della Regia')).toHaveCount(0);
  await expect(page.locator('main')).toBeFocused();
  await expectAccessible(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.regia-solo .wall-title')).toHaveText('La facciata a capanna');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Gobbo · solo per te')).toBeVisible();
  await expect(page.locator('main.regia')).toBeFocused();

  // «Apri proiezione»: a window on the projection of this channel.
  const opened = context.waitForEvent('page');
  await page.getByRole('button', { name: 'Apri proiezione (P)' }).click();
  const wall = await opened;
  await expect(wall).toHaveURL(/\/proiezione\/\?c=e2e-regia$/);
  await expect(wall.getByRole('heading', { name: 'La facciata a capanna' })).toBeVisible();
  await expect(page.getByText('Proiettore collegato')).toBeVisible();
});

test('a reload of the Regia keeps its channel, its slide and its clock: the wall goes on', async ({
  page,
  context,
}) => {
  // Without `?c=` the Regia names its own channel, and writes it in the address.
  await page.goto('/regia/');
  await expect(page.locator('main.regia')).toBeFocused();
  await expect(page).toHaveURL(/\/regia\/\?c=regia-[a-z0-9]+$/);
  const key = new URL(page.url()).searchParams.get('c');
  const wall = await context.newPage();
  await wall.goto(`/proiezione/?c=${key}`);
  await expect(wall.getByRole('heading', { name: 'Che cosa si vede per primo?' })).toBeVisible();

  await page.bringToFront();
  await page.locator('main.regia').focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(wallTitle(page)).toHaveText('Una domanda');
  await expect(page.locator('.regia-clocks')).not.toContainText('parte alla prima azione');

  await page.reload();
  await expect(page).toHaveURL(new RegExp(`c=${key}$`));
  await expect(wallTitle(page)).toHaveText('Una domanda');
  await expect(page.locator('.regia-clocks')).not.toContainText('parte alla prima azione');
  // The wall found its Regia again, on the same slide (never slide 1 in front of the class).
  await expect(wall.getByRole('heading', { name: 'Una domanda' })).toBeVisible();
  await expect(wall.getByRole('status')).toHaveCount(0);
  await expect(page.getByText('Proiettore collegato')).toBeVisible();
});
