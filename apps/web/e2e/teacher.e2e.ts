import { expect, test } from '@playwright/test';
import { API_URL, WEB_URL } from './demo-school';
import { demo, expectAccessible, pick, signInWithPassword } from './fixtures';

test.describe('docente', () => {
  test('accede con la password e trova la sua giornata', async ({ page }) => {
    await signInWithPassword(page, demo().teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Rossi');
    await expect(page.getByRole('heading', { name: 'Da sistemare' })).toBeVisible();
    // The substitution of today is waiting to be signed.
    await expect(page.getByText(/Supplenza: 3ª ora in/)).toBeVisible();
    await expectAccessible(page);
    await page.emulateMedia({ colorScheme: 'dark' });
    await expectAccessible(page);
  });

  test('senza accesso entra e torna alla pagina da cui veniva', async ({ page }) => {
    await page.goto('/organigramma?vista=1');
    await expect(page).toHaveURL(/\/accedi\?dopo=%2Forganigramma%3Fvista%3D1$/);
    await page.getByLabel('Email').fill(demo().teacherEmail);
    await page.getByLabel('Password').fill(demo().password);
    await page.getByRole('button', { name: 'Accedi' }).click();
    await expect(page).toHaveURL(/\/organigramma\?vista=1$/);
  });

  test('una password sbagliata dice cosa fare', async ({ page }) => {
    await page.goto('/accedi');
    await page.getByLabel('Email').fill(demo().teacherEmail);
    await page.getByLabel('Password').fill('password-sbagliata');
    await page.getByRole('button', { name: 'Accedi' }).click();
    await expect(page.getByText('Email o password non corretti')).toBeVisible();
  });

  test('firma un’ora, segna un’assenza e dà un voto', async ({ page }) => {
    const school = demo();
    await signInWithPassword(page, school.teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
    // The 1st hour is Rossi's every day in the demo school (the 2nd is English on some days).
    await page.goto(`/classi/${school.classId}?ora=1`);

    const topic = page.getByLabel('Argomento della 1ª ora');
    await topic.fill('Il fregio del Partenone');
    await topic.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: '1ª ora firmata' })).toBeVisible();
    const row = page.getByRole('row', { name: /1ª.*Il fregio del Partenone/ });
    await expect(row.getByText('Firmata')).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Appello della 1ª ora' })).toBeVisible();
    const presence = page.getByRole('group', { name: 'Presenza di Gialli Sara' });
    await presence.getByRole('button', { name: 'Assente' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Assenza registrata' })).toBeVisible();
    await expect(presence.getByRole('button', { name: 'Assente' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const grade = page.getByLabel(/Voto di Verdi Giulia/);
    await grade.fill('7+');
    await grade.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'Voto 7+ registrato' })).toBeVisible();
    await expect(page.getByRole('row', { name: /Verdi Giulia/ }).getByText('7+')).toBeVisible();
    await expectAccessible(page);
  });

  test('dalla scheda dello studente vede le assenze nelle sue ore', async ({ page }) => {
    const school = demo();
    await signInWithPassword(page, school.teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
    await page.goto(`/classi/${school.classId}?ora=1`);
    await page.getByRole('link', { name: 'Gialli Sara' }).first().click();
    await expect(page).toHaveURL(/\/studenti\//);
    // REG-9: the block is on top of the card, before the grades.
    await expect(
      page.getByRole('heading', { name: /Nelle mie ore|Assenze per materia/ }),
    ).toBeVisible();
    await expect(page.getByText(/Lezioni perse dal/)).toBeVisible();
    await expectAccessible(page);
  });

  test('la palette dei comandi apre una classe da tastiera', async ({ page }) => {
    const school = demo();
    await signInWithPassword(page, school.teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
    // The cockpit has loaded (session, permissions, commands of the sidebar).
    await expect(page.getByRole('heading', { name: 'Da sistemare' })).toBeVisible();
    await page.keyboard.press('ControlOrMeta+k');
    const input = page.getByRole('combobox', { name: 'Cerca un comando' });
    await input.fill('voti della');
    // The list follows the typing: Enter runs the first command once it is there.
    await expect(page.getByRole('option', { name: /Voti della/ }).first()).toBeVisible();
    await input.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/classi/${school.classId}/voti$`));
    await expect(page.getByRole('heading', { name: /Voti di/ })).toBeVisible();
  });

  test('la lista di evacuazione si apre e si stampa', async ({ page }) => {
    const school = demo();
    await signInWithPassword(page, school.teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
    await page.goto(`/classi/${school.classId}/evacuazione`);
    await expect(page.getByRole('heading', { name: /Elenco di evacuazione/ })).toBeVisible();
    // «Adesso» depends on the clock: pick the first hour so the test runs at any time of day.
    await pick(page, 'Ora', '1');
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stampa' })).toBeVisible();
    await expectAccessible(page);
  });
  test('allega alla verifica la prova del compositore: la vede solo lui', async ({ page }) => {
    const school = demo();
    await signInWithPassword(page, school.teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
    await page.goto(`/classi/${school.classId}/agenda`);
    await page.getByLabel('Argomenti').fill('Frazioni, prova del compositore');
    await page.getByRole('button', { name: 'Programma la verifica' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Verifica in agenda' })).toBeVisible();
    const item = page.locator('li.todo').filter({ hasText: 'Frazioni, prova del compositore' });
    await item.getByRole('button', { name: 'Prova' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/Riservata/)).toBeVisible();
    await dialog.getByLabel('File della prova').setInputFiles({
      name: 'frazioni.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify({ formato: 'verifiche/prova', versione: 1, dati: {} })),
    });
    await dialog.getByRole('button', { name: 'Allega' }).click();
    await expect(dialog.getByText('frazioni.json')).toBeVisible();
    // Before the day after the test it stays with the teacher.
    await expect(dialog.getByRole('button', { name: 'Mostra alla classe' })).toBeDisabled();
    await expectAccessible(page);
  });

  test('desiderata per l’orario: il docente li scrive entro la scadenza della scuola', async ({
    page,
    browser,
  }) => {
    const school = demo();
    // The presidenza takes the wishes this year, until a deadline, through the API.
    const office = await browser.newContext();
    const principal = await office.newPage();
    await signInWithPassword(principal, school.principalEmail);
    await principal.waitForURL(/\/(oggi|segreteria)$/);
    const api = async <T>(method: 'GET' | 'POST', path: string, data?: unknown): Promise<T> => {
      const response = await principal.request.fetch(`${API_URL}${path}`, {
        method,
        headers: { origin: WEB_URL, 'x-school-id': school.schoolId },
        ...(data === undefined ? {} : { data }),
      });
      expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
      return (await response.json()) as T;
    };
    const [year] = await api<{ id: string }[]>('GET', '/school-years');
    if (!year) throw new Error('No school year');
    await api('POST', '/timetable-generator/settings', {
      schoolYearId: year.id,
      days: [1, 2, 3, 4, 5],
      morningSlots: 6,
      profile: 'liceo',
      acceptsWishes: true,
      wishesDeadline: '2099-12-31',
    });
    await office.close();

    await signInWithPassword(page, school.teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
    await page.goto('/personale/desiderata');
    await expect(page.getByRole('heading', { name: 'Desiderata per l’orario' })).toBeVisible();
    await expect(page.getByText('Si scrivono fino al 31/12/2099')).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('checkbox', { name: 'Venerdì' }).check({ force: true });
    await pick(page, 'Ingresso dalla', '2');
    await page.getByRole('button', { name: 'Invia i desiderata' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Desiderata inviati' })).toBeVisible();
    await expect(page.getByText(/^Inviati il/)).toBeVisible();
    await expectAccessible(page);
  });
});
