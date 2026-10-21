import { expect, type Page, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// Administration: circulars, protocol, albo, transparency, personnel desk, payments.
async function signOut(page: Page) {
  await page.context().clearCookies();
}

test('circolare: la segreteria scrive, il dirigente firma, il docente aderisce', async ({
  page,
}) => {
  const school = demo();
  await signInWithPassword(page, school.secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  await page.goto('/segreteria/circolari');
  await expect(page.getByText('Nessuna bozza.')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Nuova circolare' }).click();
  await page.getByLabel('Oggetto').fill('Sciopero del comparto scuola');
  await page.getByLabel('Testo').fill('È proclamato uno sciopero per l’intera giornata.');
  await page.getByLabel('Adesione del personale').selectOption('strike');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Invia al dirigente per la firma' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Bozza salvata' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sciopero del comparto scuola' })).toBeVisible();
  await expect(page.getByText('Firma del dirigente')).toBeVisible();
  await expectAccessible(page);
  await signOut(page);

  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/circolari');
  await page.getByRole('button', { name: 'Firma e pubblica' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /Circolare n\. \d+ firmata/ }),
  ).toBeVisible();
  const row = page.getByRole('row', { name: /Sciopero del comparto scuola/ });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: /^Chi manca/ }).click();
  await expect(page.getByRole('dialog').getByText(/hanno preso visione/)).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await signOut(page);

  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/comunicazioni');
  await page
    .getByRole('link', { name: /Sciopero del comparto scuola/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Non aderisco' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Dichiarazione registrata' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Non aderisco' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expectAccessible(page);
});
