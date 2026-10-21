import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// Acts of the class register that are cancelled, never deleted (AGENTS.md, rule 2).
test.describe('registro di classe', () => {
  test.beforeEach(async ({ page }) => {
    await signInWithPassword(page, demo().teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
  });

  test('annulla un compito assegnato e un fuori classe', async ({ page }) => {
    await page.goto(`/classi/${demo().classId}?ora=5`);
    await page.getByLabel('Compiti della 5ª ora').fill('Esercizi da pagina 40');
    const topic = page.getByLabel('Argomento della 5ª ora');
    await topic.fill('Le equazioni di secondo grado');
    await topic.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: '5ª ora firmata' })).toBeVisible();
    await page.getByRole('button', { name: /^Annulla il compito per/ }).click();
    await page.getByLabel('Motivo').fill('Assegnato alla classe sbagliata');
    await page.getByRole('button', { name: 'Annulla l’atto' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Compito annullato' })).toBeVisible();
    await expect(page.getByText('Esercizi da pagina 40')).toHaveCount(0);

    const row = page.getByRole('row', { name: /Conti Martina/ });
    await row.getByRole('button', { name: 'Fuori classe…' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Registra' }).click();
    await expect(row.getByText('Fuori classe: PCTO')).toBeVisible();
    await row.getByRole('button', { name: 'Annulla il fuori classe di Conti Martina' }).click();
    await page.getByLabel('Motivo').fill('Non è andata in azienda');
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Annulla l’atto' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Fuori classe annullato' }),
    ).toBeVisible();
    await expect(row.getByText('Fuori classe: PCTO')).toHaveCount(0);
    await expectAccessible(page);
  });
});
