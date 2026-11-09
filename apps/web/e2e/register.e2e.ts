import { expect, test } from '@playwright/test';
import { demo, expectAccessible, fillTime, signInWithPassword } from './fixtures';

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
    // The same day, who signed corrects the topic: the previous text stays (REG-3).
    await page.getByRole('button', { name: 'Correggi l’argomento della 5ª ora' }).click();
    await page.getByRole('dialog').getByLabel('Argomento').fill('Le disequazioni di secondo grado');
    await page.getByRole('button', { name: 'Salva la correzione' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Argomento corretto' })).toBeVisible();
    await page.getByRole('button', { name: /^Corretto \(1 versione/ }).click();
    await expect(page.getByRole('dialog').getByText('Le equazioni di secondo grado')).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('dialog').press('Escape');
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

  test('prepara la lista di evacuazione a un orario esatto', async ({ page }) => {
    await page.goto(`/classi/${demo().classId}/evacuazione`);
    await fillTime(page, 'Alle', '10:25');
    // The printed sheet repeats the hour in its header (HYB-11): check the screen line.
    await expect(page.getByText(/3ª ora, alle 10:25\. Devono essere/)).toBeVisible();
    await expect(page.getByRole('table')).toBeVisible();
    await expectAccessible(page);
  });

  test('il coordinatore accetta una giustificazione in deroga', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Da sistemare' })).toBeVisible();
    await page
      .getByRole('checkbox', { name: /^Rientra nelle deroghe\s*:\s*Giulia Verdi/ })
      .check({ force: true });
    await expectAccessible(page);
    await page.getByRole('button', { name: /^Accetta la giustificazione di Giulia Verdi/ }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Giustificazione accettata in deroga' }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /^Accetta la giustificazione/ })).toHaveCount(0);
  });
});

test('il docente di religione firma la lezione solo per il suo gruppo', async ({ page }) => {
  const school = demo();
  await signInWithPassword(page, school.teacherEmail.replace('docente+', 'galli+'));
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto(`/classi/${school.classId}?ora=7`);
  // The 7th hour: on a day with no timetable (a weekend) every hour offers the group.
  await expect(
    page.locator('#sign-7').getByText('Per il gruppo Religione cattolica 4ª B'),
  ).toBeVisible();
  // With no timetable Galli is offered all his subjects (Matematica first): pick Religione.
  const subject = page.locator('#sign-7').getByRole('button', { name: /Materia$/ });
  if (await subject.count()) {
    await subject.click();
    await page.getByRole('option', { name: 'Religione cattolica' }).click();
  }
  const topic = page.getByLabel('Argomento della 7ª ora');
  await topic.fill('Le parabole');
  await topic.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: '7ª ora firmata' })).toBeVisible();
  await expect(page.getByText('Solo Religione cattolica 4ª B')).toBeVisible();
  await expectAccessible(page);
});
