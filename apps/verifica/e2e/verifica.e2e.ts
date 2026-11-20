import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { fakeRegister } from './fake-register';

/**
 * TOOL-4: «Verifica» alone (writes a test on the sheet, row B, simplified, prints, saves to a
 * file and opens it again, corrects with a proposed grade) and connected to a register (chooses
 * the assessment, matches a paper by hand, sends the proposal). Invented data only.
 */
const TOOL = process.env.E2E_TOOL_URL ?? 'http://localhost:3230';
const API = process.env.E2E_FAKE_API ?? 'http://localhost:3231';
const WEB = process.env.E2E_FAKE_WEB ?? 'http://localhost:3232';

async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

const sheet = (page: Page) => page.locator('article.sheet');

/** The letters of the options of exercise 1, in printed order. */
async function firstOptions(page: Page): Promise<string[]> {
  return sheet(page)
    .locator('[data-exercise="e1"] .sh-options li span:not(.sh-letter)')
    .allInnerTexts();
}

test('writes, prints, saves, reopens and corrects a test alone', async ({ page }) => {
  await page.goto(`${TOOL}/`);
  await expect(page.getByRole('heading', { name: 'Aggiungi un esercizio' })).toBeVisible();
  await expectAccessible(page);

  // The invented example, then the header written on the sheet itself.
  await page.getByRole('button', { name: 'Carica l’esempio' }).click();
  await expect(sheet(page)).toContainText('Il newton');
  await page.getByLabel('Titolo della verifica').fill('Verifica sul moto, 2ª B');
  await expect(page.getByText('Modifiche non salvate su file')).toBeVisible();

  // A new «vero o falso», written in its panel.
  await page.getByRole('button', { name: 'Vero o falso' }).click();
  await expect(page.getByRole('heading', { name: /Esercizio 8/ })).toBeVisible();
  await page.getByLabel('Consegna', { exact: true }).fill('Vero o falso sulla gravità?');
  for (const [i, text] of [
    'La Luna attira la Terra.',
    'Senza aria una piuma cade piano.',
  ].entries())
    await page.getByLabel(`Affermazione ${i + 1}`, { exact: true }).fill(text);
  await page.getByRole('button', { name: 'Togli la riga 4' }).click();
  await page.getByRole('button', { name: 'Togli la riga 3' }).click();
  await expect(sheet(page)).toContainText('La Luna attira la Terra.');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Chiudi il pannello dell’esercizio' }).click();
  await expect(page.getByText('Niente: la verifica è pronta')).toBeVisible();

  // Row B: the same questions, the options in another order.
  const rowA = await firstOptions(page);
  await page.getByRole('button', { name: 'Fila B', exact: true }).click();
  await expect(sheet(page)).toContainText('Fila B');
  const rowB = await firstOptions(page);
  expect([...rowB].sort()).toEqual([...rowA].sort());
  expect(rowB).not.toEqual(rowA);

  // The simplified version: the exercise left out goes, the hint comes.
  await page.getByText('Versione semplificata', { exact: true }).click();
  await expect(sheet(page)).not.toContainText('piano inclinato');
  await expect(sheet(page)).toContainText('Aiuto: Dividi lo spazio per il tempo.');
  await page.getByText('Versione semplificata', { exact: true }).click();
  await page.getByRole('button', { name: 'Fila A', exact: true }).click();

  // The key, then print: only the sheet goes to paper, with the header as text.
  await page.getByText('Con le soluzioni', { exact: true }).click();
  await expect(sheet(page)).toContainText('Dai punti al voto');
  await page.getByText('Con le soluzioni', { exact: true }).click();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.panel')).toBeHidden();
  await expect(page.locator('.tool-side')).toBeHidden();
  await expect(sheet(page).locator('span.sh-title')).toHaveText('Verifica sul moto, 2ª B');
  await page.emulateMedia({ media: 'screen' });

  // Saved to a file, a new empty work, the file opened again.
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Salva su file' }).click();
  const download = await downloading;
  const path = await download.path();
  const saved = readFileSync(path, 'utf8');
  expect(JSON.parse(saved)).toMatchObject({ format: 'estia-tool', tool: 'assessment', version: 2 });
  await page.getByRole('button', { name: 'Nuovo' }).click();
  await expect(page.getByLabel('Titolo della verifica')).toHaveValue('');
  await page.locator('input[type="file"]').setInputFiles(path);
  await expect(page.getByLabel('Titolo della verifica')).toHaveValue('Verifica sul moto, 2ª B');
  await expect(sheet(page)).toContainText('La Luna attira la Terra.');

  // Correct a new paper: closed answers counted, open ones given points, a grade proposed.
  await page.getByRole('button', { name: 'Correggi', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Elaborati' })).toBeVisible();
  await page.getByRole('button', { name: 'Nuovo elaborato' }).click();
  await expect(page.getByRole('heading', { name: 'Elaborato 4' })).toBeVisible();
  await page
    .getByRole('group', { name: 'Esercizio 1: lettere scelte' })
    .getByRole('button', { name: 'A' })
    .click();
  await page.getByLabel('Esercizio 6: punti', { exact: true }).fill('3');
  await page.getByLabel('Esercizio 7: punti', { exact: true }).fill('4');
  await page.getByLabel('Esercizio 8: punti', { exact: false }).first().fill('2');
  const row4 = page.getByRole('row', { name: /Elaborato 4/ });
  await expect(row4).toContainText('11 / 26');
  await expect(row4.locator('td strong')).toHaveText('5');
  await expectAccessible(page);
  // No names anywhere in the copy the browser keeps.
  const copy = await page.evaluate(() => Object.values(localStorage).join(''));
  expect(copy).not.toMatch(/givenName|familyName/);
});

test('connects to the register, matches a paper by hand and sends the proposal', async ({
  page,
}) => {
  const register = await fakeRegister(page, TOOL, API, WEB);
  await page.goto(`${TOOL}/`);
  await page.getByRole('button', { name: 'Carica l’esempio' }).click();
  await page.getByRole('button', { name: 'Collega il registro' }).click();
  await expect(page.getByText('Collegato come')).toBeVisible();
  expect(register.tokenRequests[0]).toMatchObject({
    code: 'e2e-code',
    client_id: 'apc_e2everifica',
  });
  // The work is still there after the round trip through the register.
  await expect(sheet(page)).toContainText('Il newton');

  await page.getByRole('button', { name: 'Correggi', exact: true }).click();
  await expect(page.getByText('Scala della scuola, dal registro')).toBeVisible();
  await page.getByRole('button', { name: /Verifica dell’agenda/ }).click();
  await page.getByRole('option', { name: /2ª B · Scienze/ }).click();
  await page.getByRole('button', { name: /Elaborato 1, voto 9/ }).click();
  await page.getByRole('option', { name: 'Bianchi Ada' }).click();
  await page.getByText('Manda anche i punti', { exact: false }).click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Manda 1 proposta' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'confermale nel registro' }),
  ).toBeVisible();
  expect(register.proposals).toEqual([
    {
      proposals: [
        { studentId: 'stu_0000000000000000000a', written: '9', points: 20, maxPoints: 22 },
      ],
    },
  ]);
  // Names stayed in the page: not in the browser's copy.
  const copy = await page.evaluate(() => Object.values(localStorage).join(''));
  expect(copy).not.toContain('Bianchi');
});
