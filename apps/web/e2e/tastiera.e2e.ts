import { expect, type Page, test } from '@playwright/test';
import {
  BodyMeetingSchema,
  CollegialSignatureSettingsSchema,
  CreatedResponseSchema,
  SchoolYearSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { API_URL, WEB_URL } from './demo-school';
import { demo, expectAccessible, fillDate, signInWithPassword, signInWithSpid } from './fixtures';

// Keyboard only, screen reader in mind (audit of 20/11: A11Y-6, 7, 9, 10, 11). Each check would
// fail on the code before the fix: the hour followed the focus, focus fell on the body, a wrong
// grade on the board did nothing, an act or a payment went out in one click, the details of a
// grade lived only in a tooltip and the events of the agenda were away from their day.

/** A call to the API with the session of `page`, as the page itself would make it. */
async function api<T>(
  page: Page,
  method: 'GET' | 'POST',
  path: string,
  schema: z.ZodType<T>,
  data?: unknown,
): Promise<T> {
  const response = await page.request.fetch(`${API_URL}${path}`, {
    method,
    headers: { origin: WEB_URL, 'x-school-id': demo().schoolId },
    ...(data === undefined ? {} : { data }),
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return schema.parse(await response.json());
}

/** Whether focus is on something of the page, not lost on `body` (WCAG 2.4.3). */
const focusKept = (page: Page) =>
  page.evaluate(() => document.activeElement !== null && document.activeElement !== document.body);

const nextSchoolDay = () => {
  const d = new Date();
  do d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(d);
};

test.describe('registro di classe, solo tastiera', () => {
  test.beforeEach(async ({ page }) => {
    await signInWithPassword(page, demo().teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
  });

  test('l’appello resta sull’ora scelta quando il focus passa (A11Y-6)', async ({ page }) => {
    await page.goto(`/classi/${demo().classId}?ora=1`);
    await expect(page.getByRole('heading', { name: 'Appello della 1ª ora' })).toBeVisible();
    await page.getByRole('button', { name: /^2ª.*apri l’appello$/ }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Appello della 2ª ora' })).toBeVisible();

    // Tab through all the hours that follow, down to the roll call.
    let reached = false;
    for (let i = 0; i < 250 && !reached; i++) {
      await page.keyboard.press('Tab');
      reached = await page.evaluate(
        () => document.activeElement?.closest('section[aria-labelledby="appello"]') !== null,
      );
    }
    expect(reached).toBe(true);
    await expect(page.getByRole('heading', { name: 'Appello della 2ª ora' })).toBeVisible();

    // «Vai all’appello», right after the chosen hour, takes the keyboard there in one step.
    await page.getByRole('button', { name: /^3ª.*apri l’appello$/ }).focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toHaveText('Vai all’appello');
    await page.keyboard.press('Enter');
    await expect(page.locator(':focus')).toHaveText('Appello della 3ª ora');

    // The mouse works as before.
    await page.getByRole('button', { name: /^4ª.*apri l’appello$/ }).click();
    await expect(page.getByRole('heading', { name: 'Appello della 4ª ora' })).toBeVisible();
    await expectAccessible(page);
  });

  test('dopo Esc, Annulla, «Oggi» e la firma il focus resta nella pagina (A11Y-7)', async ({
    page,
  }) => {
    await page.goto(`/classi/${demo().classId}?ora=1`);
    const presence = page.getByRole('group', { name: /^Presenza di Russo/ });
    const entry = presence.getByRole('button', { name: /^Entrat/ });
    await entry.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Salva' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(entry).toBeFocused();

    const exit = presence.getByRole('button', { name: /^Uscit/ });
    await exit.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Annulla', exact: true }).first().focus();
    await page.keyboard.press('Enter');
    await expect(exit).toBeFocused();

    // «Oggi» stays where it was, unavailable, instead of vanishing under the focus.
    await page.getByRole('button', { name: 'Settimana precedente' }).click();
    const today = page.getByRole('button', { name: /^Oggi/ });
    await today.focus();
    await page.keyboard.press('Enter');
    await expect(today).toHaveAttribute('aria-disabled', 'true');
    await expect(today).toBeFocused();

    // Signing an hour: its form goes away, focus goes to the next hour to sign or to the hour.
    // Today again: the hours other tests sign or cover (1st, 3rd, 5th, 7th) are left alone.
    const free = await page
      .locator('form[id^="sign-"]')
      .evaluateAll((forms) =>
        forms
          .map((f) => f.id)
          .filter((id) => !['sign-1', 'sign-3', 'sign-5', 'sign-7'].includes(id)),
      );
    if (free[0]) {
      const slot = free[0].slice(5);
      const topic = page.getByLabel(`Argomento della ${slot}ª ora`);
      await topic.fill('Ripasso da tastiera');
      await topic.press('Enter');
      await expect(
        page.getByRole('status').filter({ hasText: `${slot}ª ora firmata` }),
      ).toBeVisible();
      await expect.poll(() => focusKept(page)).toBe(true);
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              document.activeElement?.matches('input[name="topic"], button[data-hour]') ?? false,
          ),
        )
        .toBe(true);
    }
  });

  test('il tabellone non salva un voto sbagliato e lo dice sulla cella (A11Y-9)', async ({
    page,
  }) => {
    await page.goto(`/classi/${demo().classId}/scrutinio`);
    const open = page.getByRole('button', { name: /^Apri lo scrutinio del/ }).first();
    const shown = page.getByRole('group', { name: 'Scrutinio da mostrare' });
    // Wait for the page: either a scrutinio to open, or one already open.
    await expect(open.or(shown).first()).toBeVisible();
    if (!(await shown.count())) {
      await open.click();
      await expect(page.getByRole('status').filter({ hasText: 'Scrutinio aperto' })).toBeVisible();
    }
    await expect(page.getByRole('group', { name: 'Scrutinio da mostrare' })).toBeVisible();
    await expect(
      page.getByRole('group', { name: 'Scrutinio da mostrare' }).getByRole('button').first(),
    ).toHaveAttribute('aria-pressed', /true|false/);

    const cells = page.getByLabel(/^Proposta di .* per Verdi Giulia/);
    const cell = cells.nth(1);
    const before = await cell.inputValue();
    let saves = 0;
    page.on('request', (r) => {
      if (r.method() === 'POST' && /\/scrutinies\/[^/]+\/grades$/.test(r.url())) saves += 1;
    });
    for (const wrong of ['11', 'sei', '6,5', '6.5', '0']) {
      await cell.fill(wrong);
      await cell.press('Enter');
      await expect(cell).toBeFocused();
      await expect(cell).toHaveAttribute('aria-invalid', 'true');
      const describedBy = await cell.getAttribute('aria-describedby');
      await expect(page.locator(`[id="${describedBy}"]`)).toHaveText(
        'Scrivi un voto intero da 1 a 10',
      );
    }
    expect(saves).toBe(0);

    // Left and right move inside the value; they change cell only from its start or its end.
    await cell.fill('78');
    await cell.press('ArrowLeft');
    await expect(cell).toBeFocused();
    expect(await cell.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(1);
    await cell.press('ArrowRight');
    await expect(cell).toBeFocused();
    expect(await cell.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(2);
    await cell.press('ArrowLeft');
    await cell.press('ArrowLeft');
    await expect(cell).toBeFocused();
    await cell.press('ArrowLeft');
    await expect(cells.nth(0)).toBeFocused();
    // From an empty cell, right goes straight back.
    await cells.nth(0).press('ArrowRight');
    await expect(cell).toBeFocused();

    // The API's refusal shows on the cell too, not only in the message.
    await page.route(/\/scrutinies\/[^/]+\/grades$/, (route) =>
      route.request().method() === 'POST'
        ? route.fulfill({
            status: 422,
            contentType: 'application/json',
            body: JSON.stringify({
              error: { code: 'scrutiny_closed', message: 'Lo scrutinio è chiuso.' },
            }),
          })
        : route.continue(),
    );
    const other = before === '9' ? '8' : '9';
    await cell.fill(other);
    await cell.press('Enter');
    await expect(cell).toBeFocused();
    await expect(cell).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator(`[id="${await cell.getAttribute('aria-describedby')}"]`)).toHaveText(
      'Lo scrutinio è chiuso.',
    );
    await page.unroute(/\/scrutinies\/[^/]+\/grades$/);
    await expectAccessible(page);
    // At 320 px the board scrolls inside its frame: the hidden «media» and «voto» never widen
    // the page (WCAG 1.4.10).
    await page.setViewportSize({ width: 320, height: 800 });
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      )
      .toBe(true);
    await page.setViewportSize({ width: 1360, height: 900 });
    // Back as it was: nothing is saved when the value does not change.
    await cell.fill(before);
    await cell.press('Enter');
  });

  test('nel registro dei voti ogni voto si legge per intero (A11Y-11)', async ({ page }) => {
    await page.goto(`/classi/${demo().classId}/voti`);
    // The demo grades are in art, not in the first subject of the teacher.
    await page
      .getByRole('button', { name: /Materia$/ })
      .first()
      .click();
    await page.getByRole('option', { name: /arte/i }).first().click();
    await expect(page.getByRole('heading', { name: /^Voti di .*arte/i })).toBeVisible();
    const grade = page.getByRole('button', {
      name: /^Voto 7- di Verdi Giulia: sette meno, orale del .*Esposizione chiara/,
    });
    await grade.focus();
    await page.keyboard.press('Enter');
    const details = page.getByRole('dialog', { name: 'Voto di Verdi Giulia' });
    await expect(details.getByText('Esposizione chiara del fregio del Partenone')).toBeVisible();
    await expect(details.getByRole('button', { name: 'Annulla il voto' })).toBeVisible();
    await expectAccessible(page);
    await page.keyboard.press('Escape');
    await expect(grade).toBeFocused();
  });

  test('l’agenda mette ogni verifica dentro il suo giorno (A11Y-11)', async ({ page }) => {
    await page.goto(`/classi/${demo().classId}/agenda`);
    const days = page.getByRole('region', { name: /^(Lunedì|Martedì|Mercoledì|Giovedì|Venerdì)/ });
    await expect(days.first()).toBeVisible();
    const assessment = page.getByText('Verifica sull’arte greca classica');
    if (await assessment.count()) {
      // Among the days only: the agenda's own block is a region too, and holds every day.
      const day = days.filter({ has: assessment });
      await expect(day).toHaveCount(1);
      await expect(day.getByRole('heading')).toHaveText(
        /^(Lunedì|Martedì|Mercoledì|Giovedì|Venerdì) \d{2}\/\d{2}/,
      );
    }
    await expectAccessible(page);
  });
});

test('la famiglia legge data, tipo e commento dei voti come testo (A11Y-11)', async ({
  page,
  context,
}) => {
  await signInWithSpid(context, demo().guardianCookie);
  await page.goto('/');
  // The menu of the student, not the redirect: under load the redirect can take its time.
  await page
    .getByRole('navigation', { name: 'Giulia' })
    .getByRole('link', { name: 'Andamento' })
    .click();
  await expect(page).toHaveURL(/\/famiglia\/stu_[^/]+\/andamento$/);
  // Inside the grade, said aloud: «sette meno», not «sette».
  await expect(
    page.getByText(/^sette meno, orale del \d{2}\/\d{2}\/\d{4}: Esposizione chiara/),
  ).toHaveCount(1);
  // And as visible text, for the phone and the keyboard.
  // Every subject's details: other tests may have given grades in other subjects first.
  for (const summary of await page.getByText('Date e commenti').all()) await summary.click();
  await expect(
    page
      .locator('details.grade-details li')
      .filter({ hasText: /orale del \d{2}\/\d{2}\/\d{4}: Esposizione chiara del fregio/ })
      .first(),
  ).toBeVisible();
  await expectAccessible(page);
});

test('la giustificazione porta il focus al motivo e poi al messaggio (A11Y-7)', async ({
  page,
  context,
  browser,
}) => {
  // The teacher marks Giulia absent today, so the family has something to justify.
  const teacher = await browser.newContext({ baseURL: test.info().project.use.baseURL });
  const teacherPage = await teacher.newPage();
  await signInWithPassword(teacherPage, demo().teacherEmail);
  await expect(teacherPage).toHaveURL(/\/oggi$/);
  await teacherPage.goto(`/classi/${demo().classId}?ora=1`);
  const presence = teacherPage.getByRole('group', { name: 'Presenza di Verdi Giulia' });
  await presence.getByRole('button', { name: 'Assente' }).click();
  await expect(
    teacherPage.getByRole('status').filter({ hasText: 'Assenza registrata' }),
  ).toBeVisible();

  await signInWithSpid(context, demo().guardianCookie);
  await page.goto('/');
  // The menu of the student, not the redirect: under load the redirect can take its time.
  await page
    .getByRole('navigation', { name: 'Giulia' })
    .getByRole('link', { name: 'Assenze' })
    .click();
  await expect(page).toHaveURL(/\/famiglia\/stu_[^/]+\/assenze$/);
  const justify = page.getByRole('button', { name: 'Giustifica', exact: true }).first();
  await justify.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Salute' })).toBeFocused();
  await page.getByRole('button', { name: 'Giustifica', exact: true }).first().focus();
  await page.keyboard.press('Enter');
  const note = page.locator('p.callout').getByText(/^Giustificazione inviata: /);
  await expect(note).toBeFocused();
  await expectAccessible(page);

  // Put the register back as it was for the tests that follow.
  await presence.getByRole('button', { name: 'Presente' }).click();
  await expect(teacherPage.getByRole('status').filter({ hasText: 'Presente' })).toBeVisible();
  await teacher.close();
});

test.describe('segreteria: conferme e importi (A11Y-10)', () => {
  test.beforeEach(async ({ page }) => {
    await signInWithPassword(page, demo().secretaryEmail);
    await expect(page).toHaveURL(/\/segreteria$/);
  });

  test('«Chiudi da oggi» chiede conferma e «Lascia com’è» non cambia niente', async ({ page }) => {
    await page.goto('/segreteria/orario');
    const close = page.getByRole('button', { name: /^Chiudi da oggi la/ }).first();
    if ((await close.count()) === 0) return;
    const name = await close.getAttribute('aria-label');
    await close.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Non si torna indietro.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Lascia com’è' })).toBeFocused();
    await expectAccessible(page);
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('button', { name: name ?? '' })).toBeFocused();
  });

  test('gli avvisi per la classe: errore sul campo, riepilogo e nessun doppione', async ({
    page,
  }) => {
    await page.goto('/segreteria/pagamenti');
    await page.getByRole('button', { name: 'Nuovo avviso' }).click();
    const dialog = page.getByRole('dialog');
    const description = `Prova da tastiera ${Date.now()}`;
    await dialog.getByLabel(/^Causale/).fill(description);
    const amount = dialog.getByLabel('Importo in euro');
    await amount.fill('dodici euro');
    await fillDate(dialog, 'Scadenza', nextSchoolDay());
    await dialog.getByRole('button', { name: 'Crea gli avvisi' }).click();
    await expect(amount).toHaveAttribute('aria-invalid', 'true');
    await expect(amount).toBeFocused();
    await expect(amount).toHaveAccessibleDescription(/per esempio 12,50.*Importo non valido/);
    await expectAccessible(page);

    await amount.fill('1.234,50');
    await dialog.getByRole('button', { name: 'Crea gli avvisi' }).click();
    const summary = dialog.getByText(/^\d+ avvisi da 1\.?234,50\s€, scadenza \d{2}\/\d{2}\/\d{4}$/);
    await expect(summary).toBeVisible();
    const count = Number((await summary.textContent())?.split(' ')[0]);
    // The form is put aside while the summary shows: Tab stays inside the dialog.
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null),
      ).toBe(true);
    }
    await dialog.getByRole('button', { name: 'Modifica' }).click();
    await expect(amount).toHaveValue('1.234,50');
    await dialog.getByRole('button', { name: 'Crea gli avvisi' }).click();
    await dialog.getByRole('button', { name: 'Conferma' }).dblclick();
    await expect(
      page.getByRole('status').filter({ hasText: `${count} avvisi creati` }),
    ).toBeVisible();
    // One row per student: the double click sent the notices once.
    await expect(page.getByRole('cell', { name: new RegExp(`^${description} `) })).toHaveCount(
      count,
    );
  });
});

test('«Approva il verbale» chiede conferma, «Lascia com’è» non cambia niente (A11Y-10)', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const school = demo();
  await signInWithPassword(page, school.secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  // The button is there when the school approves the minutes on paper (HYB-7): the principal
  // chooses it for this test and puts the school's choice back at the end.
  const principalContext = await browser.newContext({ baseURL: WEB_URL });
  const principal = await principalContext.newPage();
  await signInWithPassword(principal, school.principalEmail);
  await principal.waitForURL(/\/(oggi|segreteria)$/);
  const before = await api(
    principal,
    'GET',
    '/school/collegial-signature-settings',
    CollegialSignatureSettingsSchema,
  );
  try {
    await api(principal, 'POST', '/school/collegial-signature-settings', z.unknown(), {
      ...before,
      minutes: 'paper',
    });
    const [year] = await api(page, 'GET', '/school-years', z.array(SchoolYearSchema));
    if (!year) throw new Error('No demo school year');
    const body = await api(page, 'POST', '/bodies', CreatedResponseSchema, {
      schoolYearId: year.id,
      kind: 'committee',
      name: `Commissione di prova ${Date.now()}`,
    });
    const meeting = await api(page, 'POST', `/bodies/${body.id}/meetings`, CreatedResponseSchema, {
      scheduledAt: new Date(Date.now() + 9 * 86_400_000).toISOString(),
      place: 'Aula di prova',
      agenda: ['Prova della conferma'],
      notify: false,
    });
    const meetingPath = `/body-meetings/${meeting.id}`;
    await api(page, 'POST', `${meetingPath}/minutes`, CreatedResponseSchema, {
      body: 'Verbale inventato per la prova della conferma.',
    });

    await page.goto(`/organi/sedute/${meeting.id}`);
    const approve = page.getByRole('button', { name: /^Approva il verbale \(versione 1\)$/ });
    await approve.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: /^Approva il verbale/ });
    await expect(dialog.getByText('Non si torna indietro.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Lascia com’è' })).toBeFocused();
    await expectAccessible(page);
    // «Lascia com’è», chosen by an Invio pressed by habit: nothing changes.
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(approve).toBeFocused();
    expect(
      (await api(page, 'GET', meetingPath, BodyMeetingSchema)).minutes.every((v) => !v.approvedAt),
    ).toBe(true);

    // Now for real: once approved, focus goes to the note that says so, not to the page.
    await page.keyboard.press('Enter');
    await dialog.getByRole('button', { name: 'Approva il verbale', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Verbale approvato' })).toBeVisible();
    await expect(page.locator('#verbale-approvato')).toBeFocused();
    expect(
      (await api(page, 'GET', meetingPath, BodyMeetingSchema)).minutes.some((v) => v.approvedAt),
    ).toBe(true);
  } finally {
    await api(principal, 'POST', '/school/collegial-signature-settings', z.unknown(), before);
    await principalContext.close();
  }
});
