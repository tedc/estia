import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// The organigram of the school year: the presidenza records and cancels the assignments, the
// whole staff reads it.
test('la presidenza registra e annulla un incarico dell’organigramma', async ({ page }) => {
  const school = demo();
  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/organigramma');
  await expect(page.getByRole('heading', { name: 'Organigramma', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Coordinatori di classe' })).toBeVisible();
  // The second class of the demo school has no coordinator.
  await expect(
    page.getByRole('row', { name: new RegExp(school.otherClassName) }).getByText('Da designare'),
  ).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Aggiungi un incarico' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Persona$/ }).click();
  await page.getByRole('option', { name: 'Prof.ssa Laura Ferri' }).click();
  await dialog.getByLabel('Incarico', { exact: true }).fill('Area 2 – Inclusione');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Registra l’incarico' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Incarico registrato' })).toBeVisible();

  const row = page.getByRole('row', { name: /Prof\.ssa Laura Ferri.*Area 2 – Inclusione/ });
  await expect(row).toBeVisible();
  await expectAccessible(page);
  await row.getByRole('button', { name: 'Annulla' }).click();
  await page.getByLabel('Motivo').fill('Nominata per errore');
  await page.getByRole('button', { name: 'Annulla l’incarico' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Incarico annullato' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Area 2 – Inclusione/ })).toHaveCount(0);
});

test('il docente legge l’organigramma senza poterlo cambiare', async ({ page }) => {
  await signInWithPassword(page, demo().teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/organigramma');
  await expect(page.getByRole('heading', { name: 'Organigramma', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dirigenza' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Aggiungi un incarico' })).toHaveCount(0);
  await expectAccessible(page);
});
