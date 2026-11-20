import { expect, type Page, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword, signInWithSpid } from './fixtures';

/** At 390 px nothing may scroll sideways but the tables meant to. */
async function expectNoSideScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('lo studente vede la sua giornata sul telefono', async ({ page, context }) => {
  await signInWithSpid(context, demo().studentCookie);
  await page.goto('/');
  await expect(page).toHaveURL(/\/famiglia\/stu_/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ciao Luca');
  await expect(page.getByRole('navigation', { name: 'Sezioni' })).toBeVisible();
  await expectNoSideScroll(page);
  await page
    .getByRole('navigation', { name: 'Sezioni' })
    .getByRole('link', { name: 'Agenda' })
    .click();
  await expect(page.getByRole('heading', { name: 'Agenda' })).toBeVisible();
  await expectNoSideScroll(page);
  await expectAccessible(page);
});

test('il registro di classe si usa anche sul telefono', async ({ page }) => {
  await signInWithPassword(page, demo().teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await expectNoSideScroll(page);
  await page.getByRole('button', { name: 'Apri il menu' }).click();
  await page.getByRole('link', { name: demo().className, exact: true }).click();
  await expect(page.getByRole('heading', { name: demo().className, level: 1 })).toBeVisible();
  await expectNoSideScroll(page);
});

test('la collaboratrice scolastica vede le supplenze di oggi sul telefono (SUB-9)', async ({
  page,
}) => {
  await signInWithPassword(page, demo().assistantEmail);
  await expect(page).toHaveURL(/\/personale$/);
  await page.getByRole('button', { name: 'Apri il menu' }).click();
  await page.getByRole('link', { name: 'Supplenze di oggi' }).click();
  await expect(page.getByRole('heading', { name: 'Supplenze di oggi', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Adesso' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Entrate e uscite delle classi' })).toBeVisible();
  // Only who covers what: never who is absent, nor why.
  await expect(page.getByText(/Assente/)).toHaveCount(0);
  // Read only: nothing to assign from here.
  await expect(page.getByRole('button', { name: /Copri|Assegna/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Stampa il foglio' })).toBeVisible();
  await expectNoSideScroll(page);
  await expectAccessible(page);
});

test('senza codice la pagina della portineria spiega cosa fare (SUB-9)', async ({ page }) => {
  await page.goto('/scuole/ABCD12345/supplenze');
  await expect(page.getByRole('alert').filter({ hasText: 'Manca il codice' })).toBeVisible();
  await expectNoSideScroll(page);
  await expectAccessible(page);
});
