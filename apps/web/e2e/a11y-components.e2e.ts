import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { demo, expectAccessible, pick, signInWithPassword, signInWithSpid } from './fixtures';

// The components of the accessibility audit of 20/11 (A11Y-5, A11Y-8, A11Y-13, A11Y-14):
// focus that enters and stays in dialogs, errors on the field that stay, names that start with
// what is seen, counts that are read out.

const ministryCode = () => `DEV${demo().schoolId.slice(-7)}`;

/** Whether the element with focus is inside `scope`. */
const focusInside = (scope: Locator) => scope.evaluate((el) => el.contains(document.activeElement));

/** Presses a key `times` times and checks after each that focus did not leave `scope`. */
async function staysInside(page: Page, scope: Locator, key: string, times: number) {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press(key);
    expect(await focusInside(scope), `${key} n. ${i + 1}`).toBe(true);
  }
}

/** WCAG 2.2 AA plus the rule that the name of a control starts with its visible text. */
async function expectNamesMatchLabels(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .options({ rules: { 'label-content-name-mismatch': { enabled: true } } })
    .exclude('nextjs-portal')
    .analyze();
  expect(
    results.violations
      .filter(
        (v) =>
          v.id === 'label-content-name-mismatch' ||
          v.impact === 'serious' ||
          v.impact === 'critical',
      )
      .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

test.describe('segreteria', () => {
  test('A11Y-5: il focus entra e resta nel registro giornaliero, poi torna al pulsante', async ({
    page,
  }) => {
    await signInWithPassword(page, demo().principalEmail);
    await page.waitForURL(/\/(oggi|segreteria)$/);
    await page.goto('/segreteria/protocollo');
    const opener = page.getByRole('button', { name: 'Registro giornaliero' });
    await opener.click();
    const dialog = page.getByRole('dialog', { name: 'Registro giornaliero' });
    await expect(dialog).toBeVisible();
    // The first field is a date of React Aria: focus is on its first segment, not left behind.
    await expect(dialog.getByRole('spinbutton').first()).toBeFocused();
    await staysInside(page, dialog, 'Tab', 20);
    await staysInside(page, dialog, 'Shift+Tab', 12);
    // A required date says so next to its label (A11Y-8).
    await expect(dialog.getByText('(obbligatorio)')).toBeVisible();
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  });

  test('A11Y-5: la finestra delle persone si apre come prima, sul primo campo', async ({
    page,
  }) => {
    await signInWithPassword(page, demo().secretaryEmail);
    await expect(page).toHaveURL(/\/segreteria$/);
    await page.goto('/segreteria/persone');
    await page.getByRole('button', { name: 'Aggiungi una persona' }).click();
    const dialog = page.getByRole('dialog', { name: 'Aggiungi una persona' });
    await expect(dialog.getByRole('button', { name: /Ruolo$/ })).toBeFocused();
    await staysInside(page, dialog, 'Tab', 12);
    await staysInside(page, dialog, 'Shift+Tab', 8);
  });

  test('A11Y-8: il codice fiscale sbagliato segna il campo, con il messaggio collegato', async ({
    page,
  }) => {
    await signInWithPassword(page, demo().secretaryEmail);
    await expect(page).toHaveURL(/\/segreteria$/);
    await page.goto('/segreteria/persone');
    await page.getByRole('button', { name: 'Aggiungi una persona' }).click();
    const dialog = page.getByRole('dialog', { name: 'Aggiungi una persona' });
    // Required fields are marked before a wrong submit (from the shared style sheet).
    const nameLabel = dialog.locator('label.field').filter({ hasText: 'Nome e cognome' });
    expect(await nameLabel.evaluate((el) => getComputedStyle(el, '::after').content)).toContain(
      '(obbligatorio)',
    );
    await dialog.getByLabel('Nome e cognome').fill('Anna Prova');
    await dialog.getByLabel('Email').fill('anna.prova@example.test');
    await dialog.getByLabel('Codice fiscale').fill('XXXXXXXXXXXXXXXX');
    await dialog.getByRole('button', { name: 'Aggiungi', exact: true }).click();
    const taxCode = dialog.getByLabel('Codice fiscale');
    await expect(taxCode).toHaveAttribute('aria-invalid', 'true');
    await expect(taxCode).toBeFocused();
    await expect(taxCode).toHaveAccessibleDescription(/.+/);
    await expect(page.getByRole('alert').filter({ hasText: /.+/ })).toBeVisible();
    await expectAccessible(page);
    // Typing again clears the mark.
    await taxCode.fill('RSSMRA80A01H501U');
    await expect(taxCode).not.toHaveAttribute('aria-invalid', 'true');
  });

  test('A11Y-8: a 320 px e col tema scuro il campo in errore e il messaggio restano leggibili', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.emulateMedia({ colorScheme: 'dark' });
    await signInWithPassword(page, demo().secretaryEmail);
    await expect(page).toHaveURL(/\/segreteria$/);
    await page.goto('/segreteria/persone');
    await page.getByRole('button', { name: 'Aggiungi una persona' }).click();
    const dialog = page.getByRole('dialog', { name: 'Aggiungi una persona' });
    await dialog.getByLabel('Nome e cognome').fill('Anna Prova');
    await dialog.getByLabel('Email').fill('anna.prova@example.test');
    await dialog.getByLabel('Codice fiscale').fill('XXXXXXXXXXXXXXXX');
    await dialog.getByRole('button', { name: 'Aggiungi', exact: true }).click();
    await expect(dialog.getByLabel('Codice fiscale')).toHaveAttribute('aria-invalid', 'true');
    const close = page.getByRole('button', { name: 'Chiudi il messaggio' });
    await expect(close).toBeVisible();
    // Nothing wider than the screen: no sideways scrolling at 320 px (WCAG 1.4.10).
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    const box = await close.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 320).toBe(true);
    await expectAccessible(page);
  });

  test('A11Y-8: una classe che esiste già dice quale e segna la sezione', async ({ page }) => {
    await signInWithPassword(page, demo().secretaryEmail);
    await expect(page).toHaveURL(/\/segreteria$/);
    await page.goto('/segreteria/classi');
    await page.getByRole('button', { name: 'Nuova classe' }).click();
    const dialog = page.getByRole('dialog');
    // The demo school has the 5ª A already (the class switcher's second class).
    await pick(dialog, 'Anno di corso', '5');
    await dialog.getByLabel('Sezione').fill('A');
    await dialog.getByRole('button', { name: 'Crea la classe' }).click();
    const section = dialog.getByLabel('Sezione');
    await expect(section).toHaveAttribute('aria-invalid', 'true');
    await expect(section).toHaveAccessibleDescription(
      'Esiste già una classe 5ª A in questo anno: scegli un’altra sezione.',
    );
    await expect(section).toBeFocused();
    await expect(
      page.getByRole('alert').filter({ hasText: 'Esiste già una classe 5ª A in questo anno' }),
    ).toBeVisible();
    await expectAccessible(page);
  });

  test('A11Y-14: il conteggio del protocollo filtrato è annunciato', async ({ page }) => {
    await signInWithPassword(page, demo().principalEmail);
    await page.waitForURL(/\/(oggi|segreteria)$/);
    await page.goto('/segreteria/protocollo');
    const count = page.getByRole('status').filter({ hasText: /^\d+ di \d+ documenti$/ });
    await expect(count).toBeVisible();
    await page.getByPlaceholder(/Cerca per oggetto/).fill('nessun documento ha questo oggetto');
    await expect(
      page.getByRole('status').filter({ hasText: /^0 di \d+ documenti$/ }),
    ).toBeVisible();
    await expectAccessible(page);
  });

  test('A11Y-14: il modulo MAD si compila da solo e dice cosa manca', async ({ page }) => {
    await signInWithPassword(page, demo().principalEmail);
    await page.waitForURL(/\/(oggi|segreteria)$/);
    await page.goto('/segreteria/mad');
    const open = page.getByLabel('Il modulo pubblico riceve messe a disposizione');
    if (!(await open.isChecked())) {
      await open.check({ force: true });
      await page.getByRole('button', { name: 'Salva le scelte' }).click();
      await expect(page.getByRole('status').filter({ hasText: 'Scelte salvate' })).toBeVisible();
    }
    await page.goto(`/scuole/${ministryCode()}/mad`);
    await expect(page.getByRole('heading', { name: 'Messa a disposizione' })).toBeVisible();
    const birth = page.getByLabel(/^Data di nascita/);
    await expect(birth).toHaveAttribute('autocomplete', 'bday');
    await expect(page.getByLabel(/^Classi di concorso/)).toHaveAccessibleDescription(
      /Per esempio A-12/,
    );
    await expectAccessible(page);
    await birth.fill('31/02/1990');
    const send = page.getByRole('button', { name: 'Invia la messa a disposizione' });
    // Active: pressing it says what is missing instead of doing nothing.
    await expect(send).toBeEnabled();
    await page.getByLabel('Cognome').fill('Prova');
    await page.getByLabel('Nome', { exact: true }).fill('Anna');
    await page.getByLabel('Codice fiscale').fill('PRVNNA90C54H501X');
    await page.getByLabel(/^Email/).fill('anna.prova@example.test');
    await page.getByLabel(/^Telefono/).fill('3331234567');
    await page.getByLabel(/^Classi di concorso/).fill('A-12');
    await page.getByLabel(/^Titoli/).fill('Laurea in lettere');
    // The demo school asks for a curriculum: an invented one-page PDF.
    await page.getByLabel(/^Curriculum/).setInputFiles({
      name: 'curriculum.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%invented curriculum\n%%EOF\n'),
    });
    await send.click();
    await expect(birth).toHaveAttribute('aria-invalid', 'true');
    await expect(birth).toBeFocused();
    await birth.fill('14/03/1990');
    await send.click();
    const declaration = page.getByRole('checkbox', { name: 'Lo dichiaro' });
    await expect(declaration).toHaveAttribute('aria-invalid', 'true');
    await expect(declaration).toHaveAccessibleDescription(/Spunta «Lo dichiaro»/);
    await expect(declaration).toBeFocused();
    await expectAccessible(page);
  });
});

test.describe('docente', () => {
  test('A11Y-8: un voto fuori scala segna la cella e il messaggio resta', async ({ page }) => {
    const school = demo();
    await signInWithPassword(page, school.teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
    await page.goto(`/classi/${school.classId}/voti`);
    await expect(page.getByRole('heading', { name: /Voti di/ })).toBeVisible();
    await page.getByRole('button', { name: 'Nuova prova per tutti' }).click();
    const cell = page.getByRole('textbox', { name: /^Voto di Verdi Giulia, / }).first();
    await cell.fill('11');
    await cell.press('Enter');
    await expect(cell).toHaveAttribute('aria-invalid', 'true');
    await expect(cell).toBeFocused();
    await expect(cell).toHaveAccessibleDescription(/.+/);
    const message = page.getByRole('alert').filter({ hasText: /^Voto di Verdi Giulia, .+: / });
    await expect(message).toBeVisible();
    // Errors stay until the person closes them (WCAG 2.2.1).
    await page.waitForTimeout(10_000);
    await expect(message).toBeVisible();
    await expectAccessible(page);
    // From the keyboard: Tab to «Chiudi il messaggio», Invio; focus goes back to the cell.
    await page.getByRole('button', { name: 'Chiudi il messaggio' }).focus();
    await page.keyboard.press('Enter');
    await expect(message).toHaveCount(0);
    await expect(cell).toBeFocused();
    // Leaving the cell for «Chiudi» did not send the refused grade again.
    await page.waitForTimeout(1_500);
    await expect(page.getByRole('alert').filter({ hasText: /.+/ })).toHaveCount(0);
    // Nothing holds the next message that went well: it goes away by itself.
    await cell.fill('7');
    await cell.press('Enter');
    const done = page.getByRole('status').filter({ hasText: 'Voto 7 registrato' });
    await expect(done).toBeVisible();
    await expect(done).toHaveCount(0, { timeout: 8_000 });
  });

  test('A11Y-5: la ricerca comandi tiene il focus, dice i risultati e lo restituisce', async ({
    page,
  }) => {
    const school = demo();
    await signInWithPassword(page, school.teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
    await expect(page.getByRole('heading', { name: 'Da sistemare' })).toBeVisible();
    const opener = page.getByRole('button', { name: /^Cerca o fai/ });
    await opener.focus();
    await page.keyboard.press('ControlOrMeta+k');
    const palette = page.getByRole('dialog', { name: 'Comandi' });
    const input = palette.getByRole('combobox', { name: 'Cerca un comando' });
    await expect(input).toBeFocused();
    await staysInside(page, palette, 'Tab', 6);
    await staysInside(page, palette, 'Shift+Tab', 6);
    await expect(palette.getByRole('status')).toHaveText(/^\d+ risultat[io]$/);
    await input.fill('zzzz nessun comando');
    await expect(palette.getByRole('status')).toHaveText(/^Nessun comando per «zzzz/);
    await expect(palette.getByRole('listbox')).toBeHidden();
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await expect(palette).toHaveCount(0);
    await expect(opener).toBeFocused();
  });
});

test.describe('famiglia e pagine pubbliche', () => {
  test('A11Y-13: i nomi cominciano con il testo visibile', async ({ page, context }) => {
    await signInWithSpid(context, demo().guardianCookie);
    await page.goto('/');
    await expect(page).toHaveURL(/\/famiglia\/stu_/);
    const base = new URL(page.url()).pathname;
    await page.goto(`${base}/colloqui`);
    await expect(page.getByRole('heading', { name: 'Prof. Rossi' })).toBeVisible();
    const slot = page.getByRole('button', { name: /, prenota$/ }).first();
    // The words on screen: the first line (the context after them is visually hidden).
    const seen = ((await slot.innerText()) ?? '').split('\n')[0]?.trim() ?? '';
    expect(seen).not.toBe('');
    await expect(slot).toHaveAccessibleName(
      new RegExp(`^${seen.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
    );
    await expectNamesMatchLabels(page);
    await page.goto(`${base}/pagelle`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNamesMatchLabels(page);
    await page.goto(`/scuole/${ministryCode()}/albo`);
    await expect(page.getByRole('heading', { name: 'Albo online', level: 1 })).toBeVisible();
    await expectNamesMatchLabels(page);
  });
});
