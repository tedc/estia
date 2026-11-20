import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * TOOL-1: «Orario» alone, as published (static site, no register, no account): the sample
 * school, the generator in the browser, a change by hand checked and one refused, a locked hour,
 * the sheets out and back in, the work saved and opened again. Accessible at every step (axe),
 * the hours of the grid chosen with the keyboard.
 */
async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    serious.map(
      (v) =>
        `${v.id}: ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(', ')}`,
    ),
  ).toEqual([]);
}

const tab = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Parti del lavoro' }).getByRole('button', { name });

test('from the sample school to a printed and exported timetable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Nuovo orario' })).toBeVisible();
  await expectAccessible(page);

  // The invented school, from a button.
  await page.getByRole('button', { name: 'Carica un esempio' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Valle Verde');
  await expect(page.getByText('I dati sono completi: puoi generare l’orario.')).toBeVisible();
  await expect(page.getByText('Modifiche non salvate su file')).toBeVisible();
  await expectAccessible(page);

  // The generator, in a worker: the page answers while it searches.
  await tab(page, 'Genera').click();
  await page.locator('.work-panel').getByRole('button', { name: 'Genera', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Orario', exact: true })).toBeVisible({
    timeout: 90_000,
  });
  const grid = page.getByRole('table').filter({ has: page.locator('caption', { hasText: '1A' }) });
  await expect(grid).toBeVisible();
  await expect(grid.locator('caption')).toContainText('27 ore a settimana');
  await expectAccessible(page);

  // A swap by hand: two hours of 1A on Monday exchange their lessons.
  const monday1 = grid.getByRole('button', { name: /^lunedì, 1ª ora/ });
  const monday2 = grid.getByRole('button', { name: /^lunedì, 2ª ora/ });
  const before1 = await monday1.textContent();
  const before2 = await monday2.textContent();
  // With the keyboard only: focus the hour, Enter to pick it, Space for the other one.
  await monday1.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Scelta: lunedì, 1ª ora.')).toBeVisible();
  await monday2.focus();
  await page.keyboard.press('Space');
  // Accepted or refused with the reason, never silently: the register's check.
  const outcome = page.locator('.toast');
  await expect(outcome).toBeVisible();
  const text = (await outcome.textContent()) ?? '';
  if (text.includes('Ore scambiate')) {
    await expect(grid.getByRole('button', { name: /^lunedì, 1ª ora/ })).toHaveText(
      (before2 ?? '').replace('2ª ora', '1ª ora'),
    );
    await expect(page.getByText('Modificato a mano')).toBeVisible();
  } else {
    expect(text).toMatch(/regola rigida|bloccata|stessa lezione|contemporanee/);
    expect(before1).not.toBeNull();
  }

  // Lock an hour: it says so in words, not only in colour.
  await page.getByRole('button', { name: 'Blocca un’ora' }).click();
  await grid.getByRole('button', { name: /^martedì, 3ª ora/ }).click();
  await expect(grid.getByRole('button', { name: /^martedì, 3ª ora.*bloccata$/ })).toBeVisible();

  // The week of a teacher and of a room.
  await page.getByRole('button', { name: 'Docente', exact: true }).click();
  await expect(page.locator('.week-grid caption')).toContainText('Ardenghi Marta');
  await page.getByRole('button', { name: 'Aula', exact: true }).click();
  await expect(page.locator('.week-grid caption')).toContainText('Laboratorio di scienze');
  await expectAccessible(page);

  // The sheet of the timetable for the register: classe;giorno;ora;materia;docente.
  await tab(page, 'Fogli e file').click();
  const [sheet] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /^Orario \(classe;giorno;ora;materia;docente\)/ }).click(),
  ]);
  const csv = readFileSync((await sheet.path()) as string, 'utf8');
  expect(csv.split(/\r?\n/)[0]).toContain('classe;giorno;ora;materia;docente;aula');
  expect(csv).toContain('1A;lunedì;1;');
  expect(csv).toContain('@valleverde.example.it');
  await expectAccessible(page);

  // The sheets of the posts and of the teachers, out and (below) back in a new work.
  const download = async (name: string) => {
    const [file] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name, exact: true }).click(),
    ]);
    return readFileSync((await file.path()) as string);
  };
  const postsSheet = await download('Esporta il foglio delle cattedre');
  const teachersSheet = await download('Esporta il foglio dei docenti');

  // The whole work as a file, and back: the timetable and the lock come with it.
  const [saved] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Salva su file' }).click(),
  ]);
  const file = readFileSync((await saved.path()) as string, 'utf8');
  const work = JSON.parse(file);
  expect(work).toMatchObject({ format: 'estia-tool', tool: 'timetable', version: 2 });
  expect(work.data.timetable.locked).toEqual([{ classId: 'c1', day: 2, slot: 3 }]);
  await expect(page.getByText('Modifiche non salvate su file')).toBeHidden();

  // A new work, then the file opened again.
  await page.getByRole('button', { name: 'Nuovo lavoro' }).click();
  await page.getByRole('button', { name: 'Comincia da capo' }).click();
  await expect(page.getByRole('heading', { name: 'Nuovo orario' })).toBeVisible();

  // The two sheets rebuild the data of the work: it can generate again.
  await tab(page, 'Fogli e file').click();
  await page
    .getByLabel('Foglio delle cattedre', { exact: true })
    .setInputFiles({ name: 'cattedre.csv', mimeType: 'text/csv', buffer: postsSheet });
  await expect(page.getByText(/^\d+ cattedre importate\.$/)).toBeVisible();
  await page
    .getByLabel('Foglio dei docenti', { exact: true })
    .setInputFiles({ name: 'docenti.csv', mimeType: 'text/csv', buffer: teachersSheet });
  await expect(page.getByText('16 docenti aggiornati.')).toBeVisible();
  await tab(page, 'Dati e vincoli').click();
  await expect(page.getByText('I dati sono completi: puoi generare l’orario.')).toBeVisible();
  await expectAccessible(page);

  // The saved file over the imported work: the browser asks first.
  page.once('dialog', (d) => void d.accept());
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'orario.json',
    mimeType: 'application/json',
    buffer: Buffer.from(file),
  });
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Valle Verde');
  await tab(page, 'Orario').click();
  await expect(
    page.getByRole('button', { name: /^martedì, 3ª ora.*bloccata$/ }).first(),
  ).toBeVisible();
});

test('says what is missing before generating, and the help page is accessible', async ({
  page,
}) => {
  await page.goto('/');
  await tab(page, 'Genera').click();
  await expect(page.getByText('Prima sistema i dati')).toBeVisible();
  await expect(
    page.locator('.work-panel').getByRole('button', { name: 'Genera', exact: true }),
  ).toBeDisabled();
  await page.goto('/aiuto/');
  await expect(page.getByRole('heading', { name: 'Aiuto: Orario' })).toBeVisible();
  await expectAccessible(page);
});
