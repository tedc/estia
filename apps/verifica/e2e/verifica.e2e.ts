import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { FakeDrawer } from './fake-drawer';
import { fakeRegister, fakeSessionRegister } from './fake-register';

/**
 * TOOL-4: «Verifica» alone (writes a test on the sheet, row B, simplified, prints, saves to a
 * file and opens it again, corrects with a proposed grade) and connected to a register (chooses
 * the assessment, matches a paper by hand, sends the proposal), and inside the register with the
 * session, where the tests are in the teacher's drawer (TOOL-49). Invented data only.
 */
const TOOL = process.env.E2E_TOOL_URL ?? 'http://localhost:3230';
const API = process.env.E2E_FAKE_API ?? 'http://localhost:3231';
const WEB = process.env.E2E_FAKE_WEB ?? 'http://localhost:3232';
const SESSION = process.env.E2E_FAKE_SESSION ?? 'http://localhost:3233';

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
  expect(JSON.parse(saved)).toMatchObject({ format: 'estia-tool', tool: 'assessment', version: 3 });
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

/** A file of «Verifica» as the drawer keeps it: the sheet of the example, with a title. */
function stored(title: string, seed: number, isExample = true): Record<string, unknown> {
  const text = readFileSync(join(__dirname, 'sample-paper.json'), 'utf8');
  const file = JSON.parse(text) as {
    data: {
      paper: { header: { title: string }; seed: number; sections: { exercises: unknown[] }[] };
    };
  };
  file.data.paper.header.title = title;
  file.data.paper.seed = seed;
  if (!isExample) for (const s of file.data.paper.sections) s.exercises = s.exercises.slice(0, 1);
  return file as unknown as Record<string, unknown>;
}

test('inside the register: the tests in the drawer, saved in versions, a conflict, a template, the paper of an assessment', async ({
  page,
}) => {
  const drawer = new FakeDrawer();
  const template = drawer.add({
    title: 'Modello di verifica scritta',
    isTemplate: true,
    content: stored('Modello di verifica scritta', 11),
  });
  const fractions = drawer.add({
    title: 'Verifica sulle frazioni',
    folder: 'Seconde/Frazioni',
    classGroupId: 'cls_0000000000000000000a',
    content: stored('Verifica sulle frazioni', 12, false),
  });
  await fakeSessionRegister(page, TOOL, SESSION, drawer);
  await page.goto(`${TOOL}/`);

  // It opens on the list of the drawer: no Drive, no «Salva su file».
  await expect(page.getByRole('heading', { name: 'Le tue prove' })).toBeVisible();
  await expect(page.getByText('Seconde › Frazioni · 2ª B · 2 esercizi')).toBeVisible();
  await expect(page.getByText('Modello · 7 esercizi')).toBeVisible();
  await expect(page.getByRole('button', { name: /Drive/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Salva su file' })).toHaveCount(0);
  await expectAccessible(page);
  await page.getByLabel('Cerca').fill('fraz');
  await expect(page.getByText('1 di 2')).toBeVisible();
  await page.getByLabel('Cerca').fill('');

  // A new test from the template: a copy with a new seed, the template stays as it is.
  await page.getByRole('button', { name: 'Nuova prova da un modello' }).click();
  await expectAccessible(page);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Modello di verifica scritta' })
    .click();
  await expect(sheet(page)).toContainText('Il newton');
  expect(drawer.items).toHaveLength(3);
  const copy = drawer.items[2];
  expect(copy).toMatchObject({ title: 'Modello di verifica scritta (nuova)', isTemplate: false });
  expect(template.versions).toHaveLength(1);
  await expect(
    page.locator('.tool-save-state').getByText('Versione 1 nel registro.'),
  ).toBeVisible();

  // Changed on the sheet, then ⌘S: a new version, the title follows the sheet.
  await page.getByLabel('Titolo della verifica').fill('Verifica sul moto, 2ª B');
  await expect(page.getByText('Modifiche non salvate nel registro')).toBeVisible();
  await page.getByLabel('Cartella').fill('Seconde/Moto');
  await page.keyboard.press('ControlOrMeta+s');
  await expect(
    page.locator('.tool-save-state').getByText('Versione 2 nel registro.'),
  ).toBeVisible();
  await expect(page.getByText('Modifiche non salvate nel registro')).toHaveCount(0);
  expect(copy?.versions).toHaveLength(2);
  expect(copy).toMatchObject({ title: 'Verifica sul moto, 2ª B', folder: 'Seconde/Moto' });
  await expectAccessible(page);

  // Saved meanwhile elsewhere: the save says so, writes nothing, and reopens the latest.
  const elsewhere = stored('Verifica sul moto, dall’altro computer', 77);
  drawer.saveElsewhere(copy?.id ?? '', elsewhere);
  await page.getByLabel('Titolo della verifica').fill('Verifica sul moto, fila unica');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'La prova è cambiata nel registro' }),
  ).toBeVisible();
  await expectAccessible(page);
  expect(copy?.versions).toHaveLength(3);
  await page.getByRole('button', { name: /Riapri l’ultima versione/ }).click();
  await expect(page.getByLabel('Titolo della verifica')).toHaveValue(
    'Verifica sul moto, dall’altro computer',
  );
  await expect(
    page.locator('.tool-save-state').getByText('Versione 3 nel registro.'),
  ).toBeVisible();

  // «Scarica» is an export: the file comes back to its test and version.
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Scarica' }).click();
  const file = JSON.parse(readFileSync(await (await downloading).path(), 'utf8'));
  expect(file).toMatchObject({
    tool: 'assessment',
    version: 3,
    data: { drawer: { itemId: copy?.id, basedOn: 3 } },
  });

  // The saved version as the paper of the assessment of the agenda.
  await page.getByRole('button', { name: 'Correggi', exact: true }).click();
  await page.getByRole('button', { name: /Verifica dell’agenda/ }).click();
  await page.getByRole('option', { name: /2ª B · Scienze/ }).click();
  await expect(page.getByRole('button', { name: 'Allega la prova alla verifica' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Allega come prova della verifica' }).click();
  await expect(page.getByText('è la prova della verifica')).toBeVisible();
  expect(copy?.given).toEqual([{ version: 3, assessmentId: 'ass_0000000000000000000a' }]);

  // Back to the list: withdrawn with a reason, never deleted.
  await page.getByRole('button', { name: 'Le tue prove' }).click();
  await expect(page.getByText('3 di 3')).toBeVisible();
  await page.getByRole('button', { name: 'Ritira «Verifica sulle frazioni»' }).click();
  await page.getByLabel(/Perché la ritiri/).fill('Rifatta per il recupero');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Ritira la prova' }).click();
  await expect(page.getByText('2 di 2')).toBeVisible();
  expect(fractions.withdrawn).toEqual({ reason: 'Rifatta per il recupero' });
  // Found again among the withdrawn ones, with its reason.
  await page.getByRole('button', { name: 'Prove ritirate' }).click();
  await expect(page.getByText('motivo: Rifatta per il recupero')).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Duplica la prova ritirata «Verifica sulle frazioni»' }),
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Nascondi le prove ritirate' }).click();
  await expect(
    page.getByText(/Dentro il registro di .*: le prove restano nel registro/),
  ).toBeVisible();

  // Changes not saved stay in the browser only as a safety net, offered again in a new page.
  await page.getByRole('button', { name: 'Apri «Verifica sul moto, 2ª B»' }).click();
  await page.getByLabel('Titolo della verifica').fill('Verifica sul moto, da finire');
  const again = await page.context().newPage();
  await fakeSessionRegister(again, TOOL, SESSION, drawer);
  await again.goto(`${TOOL}/`);
  await expect(again.getByText('modifiche non salvate nel registro')).toBeVisible();
  await again.getByRole('button', { name: 'Riprendila' }).click();
  await expect(again.getByLabel('Titolo della verifica')).toHaveValue(
    'Verifica sul moto, da finire',
  );
  await again.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(
    again.locator('.tool-save-state').getByText('Versione 4 nel registro.'),
  ).toBeVisible();
  // No names in the drawer.
  expect(JSON.stringify(drawer.items)).not.toMatch(/Bianchi|givenName|familyName/);
});
