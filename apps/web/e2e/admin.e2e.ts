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

test('protocollo: carica il titolario, registra, cerca e annulla un documento', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/protocollo');
  await expectAccessible(page);
  const load = page.getByRole('button', { name: 'Carica il titolario' });
  if (await load.isVisible()) await load.click();
  await page.getByRole('button', { name: 'Registra un documento' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Mittente', { exact: true }).fill('Ufficio scolastico regionale');
  await dialog.getByLabel('Oggetto', { exact: true }).fill('Nota sulle prove INVALSI');
  await dialog.getByLabel('Protocollo del mittente (facoltativo)').fill('12345');
  await dialog.getByLabel(/^Documento/).setInputFiles({
    name: 'nota.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n% documento di prova\n%%EOF\n'),
  });
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Registra e dai il numero' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /Registrato con il numero/ }),
  ).toBeVisible();
  await page.getByPlaceholder(/Cerca per oggetto/).fill('INVALSI');
  const row = page.getByRole('row', { name: /Nota sulle prove INVALSI/ });
  const saved = page.waitForEvent('download');
  await row.getByRole('button', { name: /^Scarica il documento/ }).click();
  expect((await saved).suggestedFilename()).toMatch(/^protocollo-1-/);
  await row.getByRole('button', { name: /^Annulla la registrazione/ }).click();
  await page.getByLabel('Motivo').fill('Registrato due volte');
  await page.getByLabel(/^Autorizzazione/).fill('Decreto del DS n. 3');
  await page.getByRole('dialog').getByRole('button', { name: 'Annulla la registrazione' }).click();
  await expect(
    row.getByText('Annullato: Registrato due volte (Decreto del DS n. 3)'),
  ).toBeVisible();
  await expectAccessible(page);
});
