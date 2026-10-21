import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// The office's screens of the modules: each test is one flow, end to end through the API.
test.describe('segreteria', () => {
  test.beforeEach(async ({ page }) => {
    await signInWithPassword(page, demo().secretaryEmail);
    await expect(page).toHaveURL(/\/segreteria$/);
  });

  test('crea un gruppo di religione e ci aggiunge due studenti', async ({ page }) => {
    await page.goto('/segreteria/gruppi');
    await expect(page.getByText('Nessun gruppo.')).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Nuovo gruppo' }).click();
    await page.getByLabel('Nome').fill('Religione 4ª B');
    await page.getByLabel('Tipo').selectOption('religion');
    await page.getByRole('button', { name: 'Crea il gruppo' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Gruppo creato' })).toBeVisible();
    const row = page.getByRole('row', { name: /Religione 4ª B/ });
    await row.getByRole('button', { name: 'Aggiungi studenti' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Verdi Giulia').check();
    await dialog.getByLabel('Gialli Sara').check();
    await expectAccessible(page);
    await dialog.getByRole('button', { name: 'Aggiungi al gruppo' }).click();
    await expect(page.getByRole('status').filter({ hasText: '2 studenti aggiunti' })).toBeVisible();
  });
});
