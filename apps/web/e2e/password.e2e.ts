import { expect, test } from '@playwright/test';
import { expectAccessible } from './fixtures';

test('il link di un invito già usato chiede un nuovo invito e toglie il token', async ({
  page,
}) => {
  await page.goto('/scegli-password?token=token-inventato-per-la-prova');
  await expectAccessible(page);
  await page.getByLabel('Nuova password').fill('una frase lunga per la prova');
  await page.getByLabel('Ripeti la password').fill('una frase lunga per la prova');
  await page.getByRole('button', { name: 'Salva la password' }).click();
  await expect(page.getByText(/Chiedi alla segreteria un nuovo invito/)).toBeVisible();
  await expect(page).toHaveURL(/\/scegli-password$/);
  await expectAccessible(page);
});
