import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import { expectAccessible } from './a11y';

/**
 * LEZ-11: «Scrivi» alone (static site, no register). An invented lesson written from zero, slides
 * moved with the keys and by dragging, one hidden and one withdrawn and put back, «Da sistemare» that
 * brings the focus to the field, an image without licence that saves but says «Serve per pubblicare»,
 * the browser's copy after a reload, the file saved, «Prova in Regia». Axe at every step.
 */

const titles = (page: Page) => page.locator('.scrivi-list .scrivi-slide-title').allInnerTexts();
const currentTitle = (page: Page) => page.locator('.scrivi-current input[id$="-title"]').first();

async function newSlide(page: Page, title: string, move: string, minutes: string) {
  await page.getByRole('button', { name: /^Nuova slide/ }).click();
  await expect(currentTitle(page)).toBeFocused();
  await currentTitle(page).fill(title);
  const form = page.locator('.scrivi-current');
  await form.getByLabel('Mossa').selectOption({ label: move });
  await form.getByLabel('Minuti').fill(minutes);
}

test('a lesson written from zero, moved, hidden, checked and saved', async ({ page }) => {
  await page.goto('/scrivi/');
  await expect(page.getByRole('heading', { name: 'Scrivi la lezione', level: 1 })).toBeVisible();
  await expect(page.getByText('Nessuna slide ancora.')).toBeVisible();
  await expectAccessible(page);

  // The heading.
  await page.getByLabel('Titolo della lezione').fill('Il ciclo dell’acqua inventato');
  await page.getByLabel('Materia').fill('Scienze');
  await page.getByLabel('Anno di corso').fill('1');
  await page.getByLabel('Filo rosso').fill('L’acqua non si consuma: cambia stato.');
  await page.getByLabel('Compiti').fill('Disegna il ciclo sul quaderno.');

  // Three slides, each after the current one.
  await newSlide(page, 'Dove va la pozzanghera?', 'Domando', '5');
  const form = page.locator('.scrivi-current');
  await form.getByLabel('Testo proiettato').fill('Ieri c’era, oggi no. Dove è andata?');
  await form
    .getByLabel('Testo di studio', { exact: true })
    .fill('L’acqua **evapora** con il calore.\n\n- sole\n- vento');
  await expect(form.locator('.scrivi-preview strong')).toHaveText('evapora');
  await expect(form.locator('.scrivi-preview li')).toHaveText(['sole', 'vento']);
  await newSlide(page, 'Il vapore sale', 'Espongo', '10');
  await newSlide(page, 'La pioggia', 'Attività', '15');
  expect(await titles(page)).toEqual(['Dove va la pozzanghera?', 'Il vapore sale', 'La pioggia']);
  // The thumbnail is the wall.
  await expect(form.locator('.thumbnail .wall-title')).toHaveText('La pioggia');
  await expect(page.locator('.scrivi-time')).toContainText('30 minuti su 30–55: nei tempi.');
  await expectAccessible(page);

  // Alt+↑ on the chosen slide moves it, and the focus stays on it.
  const pioggia = page.locator('.scrivi-slide', { hasText: 'La pioggia' });
  await pioggia.focus();
  await page.keyboard.press('Alt+ArrowUp');
  expect(await titles(page)).toEqual(['Dove va la pozzanghera?', 'La pioggia', 'Il vapore sale']);
  await expect(pioggia).toBeFocused();
  await expect(page.locator('.scrivi [aria-live="polite"]')).toHaveText(
    'Slide 2 «La pioggia»: ora è la slide 2 di 3.',
  );
  // Dragging the first slide onto the last place.
  await page
    .locator('.scrivi-list > li', { hasText: 'Dove va la pozzanghera?' })
    .dragTo(page.locator('.scrivi-list > li', { hasText: 'Il vapore sale' }));
  expect(await titles(page)).toEqual(['La pioggia', 'Il vapore sale', 'Dove va la pozzanghera?']);

  // Hidden: in the file, not on the wall, not in the minutes.
  await page.locator('.scrivi-slide', { hasText: 'Il vapore sale' }).click();
  await page.getByRole('button', { name: 'Nascondi' }).click();
  await expect(page.getByRole('button', { name: 'Nascondi' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('.scrivi-slide', { hasText: 'Il vapore sale' })).toContainText(
    'nascosta',
  );
  await expect(page.getByText('Slide nascosta: resta nel file')).toBeVisible();
  await expect(page.locator('.scrivi-time')).toContainText('20 minuti su 30–55');

  // Withdrawn and put back at its place.
  await page.getByRole('button', { name: 'Ritira' }).click();
  expect(await titles(page)).toEqual(['La pioggia', 'Dove va la pozzanghera?']);
  await expect(page.getByRole('button', { name: 'Rimettila' })).toBeFocused();
  await page.getByRole('button', { name: 'Rimettila' }).click();
  expect(await titles(page)).toEqual(['La pioggia', 'Il vapore sale', 'Dove va la pozzanghera?']);
  // Two withdrawn one after the other: the first is not lost, both come back to their place.
  await page.locator('.scrivi-slide', { hasText: 'Il vapore sale' }).click();
  await page.getByRole('button', { name: 'Ritira' }).click();
  await page.locator('.scrivi-slide', { hasText: 'La pioggia' }).click();
  await page.getByRole('button', { name: 'Ritira' }).click();
  expect(await titles(page)).toEqual(['Dove va la pozzanghera?']);
  await expect(page.locator('.scrivi-withdrawn')).toContainText('e prima un’altra');
  await page.getByRole('button', { name: 'Rimettila' }).click();
  await page.getByRole('button', { name: 'Rimettila' }).click();
  expect(await titles(page)).toEqual(['La pioggia', 'Il vapore sale', 'Dove va la pozzanghera?']);
  await expect(page.getByRole('button', { name: 'Rimettila' })).toHaveCount(0);

  // «Da sistemare» brings the focus to the field: a slide without a section.
  const fix = page.locator('.scrivi-fix');
  const noSection = fix.getByRole('button', { name: /Slide 1 «La pioggia».*sezione/ }).first();
  await expect(noSection).toBeVisible();
  await expect(fix.locator('li').first()).toContainText(/Consiglio|Serve per pubblicare/);
  await noSection.click();
  await expect(page.locator('.scrivi-current [id$="-section"]')).toBeFocused();

  // An image without licence: kept, saved, and «Serve per pubblicare» in words.
  await page.locator('.scrivi-slide', { hasText: 'La pioggia' }).click();
  await form.getByRole('button', { name: 'Aggiungi un’immagine' }).click();
  await form.getByLabel('Da dove viene il file').selectOption('embedded');
  await form.getByLabel('File dal computer').setInputFiles({
    name: 'nuvola.svg',
    mimeType: 'image/svg+xml',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 30"><rect width="40" height="30" fill="#8fa9b8"/></svg>',
    ),
  });
  await expect(form.getByText('«nuvola.svg» è dentro la lezione.')).toBeVisible();
  await form.getByLabel(/Didascalia: il soggetto/).fill('Una nuvola disegnata');
  await expect(form.locator('.scrivi-image-state')).toContainText('Serve per pubblicare');
  await expect(form.locator('.thumbnail img')).toHaveAttribute('alt', 'Una nuvola disegnata');
  const needed = fix.locator('li[data-severity="needed_to_publish"]');
  await expect(needed).toHaveCount(2);
  await expect(needed.first()).toContainText('Serve per pubblicare');
  await expect(page.locator('.scrivi-fix-summary')).toContainText('2 servono per pubblicare');
  await needed
    .filter({ hasText: /la licenza dell’immagine/ })
    .getByRole('button')
    .click();
  await expect(form.getByLabel('Licenza')).toBeFocused();
  await expectAccessible(page);

  // The browser keeps every change.
  await page.reload();
  expect(await titles(page)).toEqual(['La pioggia', 'Il vapore sale', 'Dove va la pozzanghera?']);
  await expect(page.getByLabel('Titolo della lezione')).toHaveValue(
    'Il ciclo dell’acqua inventato',
  );

  // Saved to a file: the image is in it, still without licence.
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Salva su file' }).click();
  const file = JSON.parse(await readFile(await (await download).path(), 'utf8'));
  expect(file).toMatchObject({ format: 'estia-tool', tool: 'lessons', version: 1 });
  expect(file.data.slides.map((s: { title: string }) => s.title)).toEqual([
    'La pioggia',
    'Il vapore sale',
    'Dove va la pozzanghera?',
  ]);
  expect(file.data.slides[0].images[0]).toMatchObject({
    source: 'embedded',
    caption: 'Una nuvola disegnata',
    licence: 'unknown',
    basis: 'none',
    pickedBy: 'teacher',
  });
  expect(file.data.slides[1].hidden).toBe(true);

  // «Prova in Regia» opens this lesson as it is.
  const regia = page.waitForEvent('popup');
  await page.getByRole('link', { name: /Prova in Regia/ }).click();
  const tab = await regia;
  await expect(tab.locator('.regia-now .wall-title')).toHaveText('La pioggia');
});
