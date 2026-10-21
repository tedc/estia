import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// The office's screens of the modules: each test is one flow, end to end through the API.
test.describe('segreteria', () => {
  test.beforeEach(async ({ page }) => {
    await signInWithPassword(page, demo().secretaryEmail);
    await expect(page).toHaveURL(/\/segreteria$/);
  });

  test('crea un gruppo di lingua e ci aggiunge due studenti', async ({ page }) => {
    await page.goto('/segreteria/gruppi');
    await expect(page.getByRole('row', { name: /Religione cattolica 4ª B/ })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Nuovo gruppo' }).click();
    await page.getByLabel('Nome').fill('Lingua tedesca 4ª B');
    await page.getByLabel('Tipo').selectOption('language');
    await page.getByRole('button', { name: 'Crea il gruppo' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Gruppo creato' })).toBeVisible();
    const row = page.getByRole('row', { name: /Lingua tedesca 4ª B/ });
    await row.getByRole('button', { name: 'Aggiungi studenti' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Verdi Giulia').check();
    await dialog.getByLabel('Gialli Sara').check();
    await expectAccessible(page);
    await dialog.getByRole('button', { name: 'Aggiungi al gruppo' }).click();
    await expect(page.getByRole('status').filter({ hasText: '2 studenti aggiunti' })).toBeVisible();
  });

  test('registra il trasferimento di una studentessa e lo storico resta', async ({ page }) => {
    await page.goto('/segreteria/studenti');
    await page.getByRole('link', { name: 'Russo Elisa' }).click();
    await expect(page.getByRole('heading', { name: 'Elisa Russo', level: 1 })).toBeVisible();
    await page.getByRole('button', { name: 'Trasferimento o ritiro' }).click();
    await page.getByLabel('Scuola di destinazione (per un trasferimento)').fill('Liceo Galilei');
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Chiudi l’iscrizione' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Iscrizione chiusa' })).toBeVisible();
    await expect(
      page.getByText('Trasferimento ad altra scuola, verso Liceo Galilei'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Trasferimento o ritiro' })).toHaveCount(0);
    await expectAccessible(page);
  });

  test('annulla una nota sanitaria con il motivo', async ({ page }) => {
    await page.goto('/segreteria/studenti');
    await page.getByRole('link', { name: 'Verdi Giulia' }).click();
    await page.getByRole('link', { name: 'Registro dello studente' }).click();
    await page.getByRole('button', { name: 'Mostra le note sanitarie' }).click();
    await page.getByRole('button', { name: /^Annulla la nota sanitaria/ }).click();
    await page.getByLabel('Motivo').fill('Registrata sullo studente sbagliato');
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Annulla l’atto' }).click();
    await expect(page.getByText('Annullata: Registrata sullo studente sbagliato')).toBeVisible();
    await expectAccessible(page);
  });

  test('scheda: delega al ritiro, tutore escluso e poi riammesso', async ({ page }) => {
    await page.goto('/segreteria/studenti');
    await page.getByRole('link', { name: 'Verdi Giulia' }).click();
    await expect(
      page.getByRole('heading', { name: 'Famiglia e persone autorizzate' }),
    ).toBeVisible();
    await expect(page.getByRole('row', { name: /Maria Verdi/ })).toBeVisible();
    await expectAccessible(page);

    await page.getByRole('button', { name: 'Aggiungi un delegato' }).click();
    await page.getByLabel('Nome e cognome del delegato').fill('Anna Neri');
    await page.getByLabel('Documento di riconoscimento').fill('Carta d’identità CA00000AA');
    await page.getByRole('button', { name: 'Registra la delega' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Delega registrata' })).toBeVisible();
    await expect(page.getByRole('row', { name: /Anna Neri.*Delegato al ritiro/ })).toBeVisible();

    await page.getByRole('button', { name: /^Escludi Maria Verdi/ }).click();
    await page.getByLabel(/^Provvedimento/).fill('Decreto del tribunale del 14/10');
    await page.getByRole('button', { name: 'Escludi', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Accesso tolto' })).toBeVisible();
    await expect(
      page.getByRole('row', { name: /Maria Verdi/ }).getByText('No, escluso'),
    ).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Ripristina l’accesso di Maria Verdi' }).click();
    await page.getByLabel(/^Provvedimento/).fill('Revoca del decreto');
    await page.getByRole('button', { name: 'Ripristina', exact: true }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Accesso ripristinato' }),
    ).toBeVisible();
  });
});
