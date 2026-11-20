import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { toWhom } from '../src/labels';

/**
 * TOOL-2: «Supplenze» alone, as published (static site, no register): the referente loads the
 * invented school, sees the hours to cover with the candidates best first and their reasons,
 * assigns one (click the name, then «Sì»), marks another absent, takes a choice back, prints the
 * signature sheet and the desk sheet, exports the signature sheet, and finds everything again
 * after a reload. Accessible (axe, WCAG 2.1 AA) at each step.
 */

async function expectAccessible(page: Page) {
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

/** A select of packages/ui (React Aria): open it by its label, pick the option. */
async function pick(scope: Page | Locator, page: Page, label: string, option: string) {
  await scope.getByRole('button', { name: new RegExp(label) }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  // Monday 23 November 2026, 9:00 in Rome: the sample makes its absences on this day.
  await page.clock.setFixedTime(new Date('2026-11-23T08:00:00Z'));
  // Printing opens no dialog here: the page only says which sheet it would print.
  await page.addInitScript(() => {
    window.print = () => {
      document.body.dataset.printed = document.body.dataset.print ?? 'day';
    };
  });
});

test('the day of substitutions, alone in the browser', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Comincia' })).toBeVisible();
  await expectAccessible(page);

  // A wrong timetable says what is wrong, by line.
  await page
    .getByLabel('Importa l’orario (CSV)')
    .first()
    .setInputFiles({
      name: 'orario.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('classe;giorno;ora;materia;docente\nZZ;lun;1;Italiano;a@x.example\n'),
    });
  await expect(page.locator('.problems')).toContainText('Riga 2: Classe non riconosciuta');

  await page.getByRole('button', { name: 'Carica i dati di esempio' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('lunedì 23 novembre 2026');
  const hours = page.getByTestId('uncovered');
  await expect(hours.first()).toBeVisible();
  const before = await hours.count();
  expect(before).toBeGreaterThan(8);
  // The candidates come with the reasons of the register's engine.
  await expect(page.locator('.candidates').first()).toContainText(
    /a disposizione|insegna nella classe|la sua classe è fuori/,
  );
  await expectAccessible(page);

  // Click a name, then «Sì»: the hour is covered and leaves the list.
  const row = hours.filter({ has: page.locator('.candidates') }).first();
  const pickButton = row.locator('button.pick').first();
  const substitute = (await pickButton.textContent())?.trim() ?? '';
  await pickButton.click();
  await expect(row.getByText(`Assegnare ${toWhom(substitute)} la supplenza`)).toBeVisible();
  await row.getByRole('button', { name: 'Sì' }).click();
  await expect(hours).toHaveCount(before - 1);
  const covered = page.locator('.row.covered', { hasText: `Supplenza ${toWhom(substitute)}` });
  await expect(covered).toBeVisible();

  // Another teacher absent from the 2nd hour on: more hours to cover.
  await pick(page.locator('.absences'), page, 'Docente assente', 'Paolo Neri');
  await pick(page.locator('.absences'), page, 'Assente dalla', '2ª ora');
  await page.getByRole('button', { name: 'Segna assente' }).click();
  await expect(page.getByRole('button', { name: 'Togli Paolo Neri dagli assenti' })).toBeVisible();
  await expect(hours.filter({ hasText: 'Paolo Neri' }).first()).toBeVisible();
  await expect(page.locator('.row', { hasText: 'Paolo Neri' }).first()).not.toContainText('1ª ora');

  // Printing: the signature sheet with the substitute, the desk sheet without the absent.
  await page.getByRole('button', { name: 'Foglio firme', exact: true }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'signatures');
  const signatures = page.locator('.sheet-signatures');
  await expect(signatures).toContainText(substitute);
  await expect(signatures.locator('th', { hasText: 'Firma' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Foglio per i collaboratori' }).click();
  await expect(page.locator('body')).toHaveAttribute('data-printed', 'desk');
  const desk = page.locator('.sheet-desk');
  await expect(desk).toContainText(substitute);
  await expect(desk).toContainText('Da vigilare');
  await expect(desk).not.toContainText('Paolo Neri');
  // In print only the chosen sheet shows.
  await page.evaluate(() => {
    document.body.dataset.print = 'desk';
  });
  await page.emulateMedia({ media: 'print' });
  await expect(desk).toBeVisible();
  await expect(page.locator('.rows')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => {
    delete document.body.dataset.print;
  });

  // The signature sheet as a spreadsheet.
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Esporta il foglio firme' }).click(),
  ]);
  expect(file.suggestedFilename()).toBe('foglio-firme-2026-11-23.csv');

  // The school decides the order: with «Meno supplenze nel mese» first the list changes.
  await page.getByText('Dati e criteri della scuola').click();
  await expect(
    page.getByRole('group', { name: 'Ordine dei criteri per proporre i docenti' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Sposta su: Meno supplenze nel mese' }).click();
  await expect(page.locator('.criteria li').nth(9)).toContainText('Meno supplenze nel mese');
  await expectAccessible(page);

  // Everything stays in the browser: after a reload the same day, the same choice.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('lunedì 23 novembre 2026');
  await expect(
    page.locator('.row.covered', { hasText: `Supplenza ${toWhom(substitute)}` }),
  ).toBeVisible();

  // «Togli»: the hour is to cover again.
  await page
    .locator('.row.covered', { hasText: `Supplenza ${toWhom(substitute)}` })
    .getByRole('button', { name: 'Togli' })
    .click();
  await expect(
    page.locator('.row.covered', { hasText: `Supplenza ${toWhom(substitute)}` }),
  ).toHaveCount(0);

  // The next day has no absences: nothing to cover.
  await page.getByRole('button', { name: 'Giorno successivo' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('martedì 24 novembre 2026');
  await expect(page.getByText('Nessuna ora da coprire')).toBeVisible();
});

test('help and privacy say what the tool keeps', async ({ page }) => {
  await page.goto('/aiuto/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Aiuto');
  await expectAccessible(page);
  await page.goto('/privacy/');
  await expect(page.getByText('mai il motivo dell’assenza')).toBeVisible();
  await expectAccessible(page);
});
