import { expect, test } from '@playwright/test';
import { expectAccessible } from './a11y';

/**
 * LEZ-13: «Stampa» alone (static site, no register), with the invented lesson. The handout carries the
 * study text, the card and the images of the slides chosen in the address, the credits at the end, and
 * never the notes of the Regia; the outline has the total; the answer sheet the numbers of the Regia
 * without the questions. In print only the sheet is left. Axe on every sheet.
 */

test('the handout prints the chosen slides, never the notes of the Regia', async ({ page }) => {
  await page.goto('/stampa/');
  await expect(page.getByRole('heading', { name: 'Stampa: Dispensa', level: 1 })).toBeVisible();
  const doc = page.locator('article.handout');
  await expect(doc.getByRole('heading', { level: 3 })).toHaveText([
    'Che cosa si vede per primo?',
    'La facciata a capanna',
    'Una domanda',
    'Una slide troppo lunga, apposta',
    'Crediti delle immagini',
  ]);
  await expect(doc.locator('strong', { hasText: 'capanna' })).toBeVisible();
  await expect(doc.getByText('Descrizione per la dispensa')).toBeVisible();
  // Never the direction, the spoken text, the likely questions or the pages; never the hidden slide.
  for (const secret of [
    'Nota della Regia',
    'Guardate in alto',
    'Perché si chiama capanna?',
    'pagine 99-104',
    'Slide nascosta',
  ]) {
    await expect(page.getByText(secret)).toHaveCount(0);
  }
  await expect(doc.getByRole('img', { name: 'Dettaglio: il portale' })).toBeVisible();
  await expectAccessible(page);

  // Choose the second and third slides: the address says it, the handout follows.
  await page.getByRole('checkbox', { name: /^1\./ }).uncheck();
  await page.getByRole('checkbox', { name: /^4\./ }).uncheck();
  await page.getByRole('button', { name: 'Aggiorna la dispensa' }).click();
  await expect(page).toHaveURL(/[?&]s=1&s=2(&|$)/);
  await expect(doc.getByRole('heading', { level: 3 })).toHaveText([
    'La facciata a capanna',
    'Una domanda',
    'Crediti delle immagini',
  ]);
  // The same image on two slides is credited once, with both.
  await expect(doc.locator('.handout-credits li')).toHaveCount(3);
  await expect(doc.locator('.handout-credits li').first()).toContainText('slide 2 e 3');

  // In print the choices and the frame are gone, the sheet stays.
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('button', { name: 'Aggiorna la dispensa' })).toBeHidden();
  await expect(page.locator('.tool-head')).toBeHidden();
  await expect(doc.getByRole('heading', { name: 'La facciata a capanna' })).toBeVisible();
  await page.emulateMedia({ media: 'screen' });

  // The choice survives a look at the other sheets.
  await page.getByRole('link', { name: 'Scaletta', exact: true }).click();
  await expect(page).toHaveURL(/v=scaletta.*s=1&s=2/);
  await page.getByRole('link', { name: 'Dispensa', exact: true }).click();
  await expect(doc.getByRole('heading', { level: 3 })).toHaveCount(3);
});

test('the outline lists every slide with the total', async ({ page }) => {
  await page.goto('/stampa/?v=scaletta');
  await expect(page.getByRole('heading', { name: 'Stampa: Scaletta', level: 1 })).toBeVisible();
  const rows = page.locator('article.outline tbody tr');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(1)).toContainText('La facciata a capanna');
  await expect(rows.nth(1)).toContainText('Osservazione guidata');
  await expect(page.locator('article.outline tfoot')).toContainText('16 minuti');
  await expectAccessible(page);
});

test('the answer sheet has the numbers of the Regia, not the questions', async ({ page }) => {
  await page.goto('/stampa/?v=foglio');
  await expect(
    page.getByRole('heading', { name: 'Stampa: Foglio delle risposte', level: 1 }),
  ).toBeVisible();
  const rows = page.locator('.answers-row');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('Pausa 1');
  await expect(rows.first().locator('.answers-letter')).toHaveText(['A', 'B', 'C']);
  await expect(page.getByText('Che cosa sta sopra il portale?')).toHaveCount(0);
  await expectAccessible(page);

  // The Regia calls the same pause «Pausa 1».
  await page.goto('/regia/?c=e2e-stampa');
  await expect(page.locator('main.regia')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.regia-gobbo')).toContainText('Pausa 1');
});

test('the lesson of Scrivi, when this browser has none, says so', async ({ page }) => {
  await page.goto('/stampa/?d=scrivi&v=foglio');
  await expect(page.getByText('Scrivi non ha ancora una lezione')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Dispensa', exact: true })).toHaveAttribute(
    'href',
    /d=scrivi/,
  );
});
