import { expect, type Locator, type Page, test } from '@playwright/test';
import {
  BodyMeetingSchema,
  CollegialSignatureSettingsSchema,
  ConnectionReportDetailSchema,
  ConnectionReportListSchema,
  CreatedResponseSchema,
  MeResponseSchema,
  SchoolYearSchema,
} from '@registro/contracts';
import { z } from 'zod';
import { API_URL, WEB_URL } from './demo-school';
import { demo, expectAccessible, fillDate, pick, signInWithPassword } from './fixtures';

const VIDEO_URL = 'https://video.example.test/seduta-finta';
const CONFIRMATION = 'Ho verificato che il resoconto riguarda questa seduta';
const HEADER = 'Email,Nome,Ingresso,Uscita,Durata';
const connectionCsv = (email: string, duration = 0) =>
  `${HEADER}\n${email},Nome finto non usato per abbinare,2026-11-09T15:00:00+01:00,2026-11-09T16:00:00+01:00,${duration}\n`;

test('resoconti: colonne, riscontri indipendenti dall’appello, stampa e storico degli annullati', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const school = demo();
  await signInWithPassword(page, school.secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  const reader = await browser.newContext({ baseURL: WEB_URL });
  try {
    const teacherPage = await reader.newPage();
    await signInWithPassword(teacherPage, school.teacherEmail);
    await expect(teacherPage).toHaveURL(/\/oggi$/);
    const { body, teacher, office } = await prepareBody(page, teacherPage);

    await page.goto('/organi');
    await page.getByRole('button', { name: `Convoca: ${body.name}`, exact: true }).click();
    const dialog = page.getByRole('dialog');
    const day = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
    await fillDate(dialog, 'Giorno', day);
    await dialog.getByLabel('Luogo').fill('Videoconferenza di prova');
    const onlineUrl = dialog.getByLabel('Link alla riunione online (facoltativo, HTTPS)');
    await expect(onlineUrl).toHaveAttribute('type', 'url');
    await expect(onlineUrl).toHaveAttribute('maxlength', '2048');
    await onlineUrl.fill(VIDEO_URL);
    await dialog.getByLabel(/^Ordine del giorno/).fill('Verifica dei collegamenti di prova');
    await dialog.getByRole('button', { name: 'Convoca', exact: true }).click();
    await expect(page).toHaveURL(/\/organi\/sedute\/bmt_/);
    const meetingId = page.url().split('/').at(-1);
    if (!meetingId) throw new Error('No meeting id');
    const meetingPath = `/body-meetings/${meetingId}`;
    const reportPath = `${meetingPath}/connection-reports`;
    const meeting = await api(page, 'GET', meetingPath, BodyMeetingSchema);
    const teacherRow = meeting.attendance.find((a) => a.userId === teacher.id);
    const officeRow = meeting.attendance.find((a) => a.userId === office.id);
    if (!teacherRow || !officeRow) throw new Error('Missing demo attendance');
    const settings = await api(
      page,
      'GET',
      '/school/collegial-signature-settings',
      CollegialSignatureSettingsSchema,
    );
    await api(page, 'POST', `${meetingPath}/attendance`, CreatedResponseSchema, {
      entries: [
        { attendanceId: teacherRow.id, present: false },
        { attendanceId: officeRow.id, present: true },
      ],
      fromSheet: settings.attendance === 'paper',
    });
    // Keep the meeting open so this scenario can later change attendance and cancel it.
    const before = await api(page, 'GET', meetingPath, BodyMeetingSchema);
    await page.reload();
    await expect(page.getByText(/Verbale approvato il/)).toHaveCount(0);
    const link = page.getByRole('link', { name: 'Partecipa alla riunione' });
    await expect(link).toHaveAttribute('href', VIDEO_URL);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(
      page.getByText('L’apertura del link non attesta la presenza alla seduta.'),
    ).toBeVisible();

    const panel = page.getByRole('region', { name: 'Resoconti dei collegamenti' });
    await expect(panel.getByText('Collegamenti non verificati.')).toBeVisible();
    await panel.getByRole('button', { name: 'Importa un resoconto', exact: true }).click();
    const file = panel.getByLabel('File CSV del resoconto');
    const save = panel.getByRole('button', { name: 'Importa il resoconto', exact: true });
    let previewRequests = 0;
    page.on('request', (request) => {
      if (request.method() === 'POST' && request.url() === `${API_URL}${reportPath}/preview`)
        previewRequests++;
    });
    await file.setInputFiles(csvFile('troppo-grande.csv', 'a'.repeat(400_001)));
    await expect(page.getByRole('alert').filter({ hasText: '400 kB' })).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Leggi le colonne' })).toBeDisabled();
    await expect(save).toBeDisabled();
    await file.setInputFiles(csvFile('troppi-caratteri.csv', 'a'.repeat(100_001)));
    await expect(page.getByRole('alert').filter({ hasText: '100000 caratteri' })).toBeVisible();
    await expect(save).toBeDisabled();
    expect(previewRequests).toBe(0);

    const csv = `${connectionCsv(school.teacherEmail)}esterno@example.test,Esterno,,,60\nesterno@example.test,Riconnessione,,,30\n,Anonimo,,,\n`;
    await file.setInputFiles(csvFile('collegamenti-demo.csv', csv));
    await pick(panel, 'Servizio di provenienza', 'google_meet');
    await panel.getByRole('button', { name: 'Leggi le colonne' }).click();
    await expect(panel.getByRole('alert')).toContainText('Seleziona almeno la colonna');
    await expect(save).toBeDisabled();
    for (const [label, value] of [
      ['Email', '0'],
      ['Nome (facoltativo)', '1'],
      ['Ingresso', '2'],
      ['Uscita', '3'],
      ['Durata', '4'],
    ] as const) {
      await pick(panel, label, value);
    }
    await panel.getByRole('button', { name: 'Anteprima', exact: true }).click();
    const comparison = panel.getByRole('table', {
      name: 'Confronto con l’appello attuale',
      exact: true,
    });
    const teacherComparison = comparison.getByRole('row', {
      name: new RegExp(teacher.displayName),
    });
    await expect(teacherComparison).toContainText('Assente');
    await expect(teacherComparison).toContainText('Collegamento riscontrato');
    await expect(teacherComparison).toContainText('0 s');
    const mismatch = comparison.getByRole('row', { name: new RegExp(office.displayName) });
    await expect(mismatch).toContainText('Presente');
    await expect(mismatch).toContainText('Non trovato nel resoconto');
    await expect(mismatch).toContainText('Sconosciuta');
    const noAccount = comparison.getByRole('row', { name: /Esperto fittizio senza account/ });
    await expect(noAccount).toContainText('Non registrato');
    await expect(noAccount).toContainText('Account non associato');
    await expect(panel.getByText(/Righe non abbinate: 3; righe duplicate: 2/)).toBeVisible();
    await expect(save).toBeDisabled();
    await confirmPreview(panel);
    // Every changed input needs a fresh preview and a new confirmation.
    await pick(panel, 'Servizio di provenienza', 'microsoft_teams');
    await expect(panel.getByRole('heading', { name: 'Anteprima del resoconto' })).toHaveCount(0);
    await expect(save).toBeDisabled();
    await panel.getByRole('button', { name: 'Anteprima', exact: true }).click();
    await confirmPreview(panel);
    await pick(panel, 'Unità della durata', 'minutes');
    await expect(save).toBeDisabled();
    await expect(panel.getByRole('heading', { name: 'Anteprima del resoconto' })).toHaveCount(0);
    await pick(panel, 'Unità della durata', 'seconds');
    await panel.getByRole('button', { name: 'Anteprima', exact: true }).click();
    await confirmPreview(panel);
    await panel.getByLabel('Riga di intestazione (da 1)').fill('2');
    await expect(save).toBeDisabled();
    await expect(panel.getByRole('heading', { name: 'Anteprima del resoconto' })).toHaveCount(0);
    await panel.getByLabel('Riga di intestazione (da 1)').fill('1');
    await panel.getByRole('button', { name: 'Leggi le colonne' }).click();
    await confirmPreview(panel);
    await pick(panel, 'Durata', '');
    await expect(save).toBeDisabled();
    await expect(panel.getByRole('heading', { name: 'Anteprima del resoconto' })).toHaveCount(0);
    await pick(panel, 'Durata', '4');
    await panel.getByRole('button', { name: 'Anteprima', exact: true }).click();
    await confirmPreview(panel);
    await file.setInputFiles(csvFile('collegamenti-demo.csv', csv));
    await expect(save).toBeDisabled();
    await expect(panel.getByRole('heading', { name: 'Anteprima del resoconto' })).toHaveCount(0);
    await panel.getByRole('button', { name: 'Leggi le colonne' }).click();
    await confirmPreview(panel);
    expect((await api(page, 'GET', meetingPath, BodyMeetingSchema)).attendance).toEqual(
      before.attendance,
    );
    await expectAccessible(page);
    await save.click();
    await expect(page.getByRole('status').filter({ hasText: 'Resoconto importato' })).toBeVisible();
    await expect(
      panel.getByRole('heading', {
        name: 'Appello attuale e collegamenti salvati all’importazione',
      }),
    ).toBeVisible();
    const list = await api(page, 'GET', reportPath, ConnectionReportListSchema);
    const first = list.reports[0];
    if (!first) throw new Error('No imported report');
    const detail = await api(
      page,
      'GET',
      `${reportPath}/${first.id}`,
      ConnectionReportDetailSchema,
    );
    const after = await api(page, 'GET', meetingPath, BodyMeetingSchema);
    expect(after.attendance).toEqual(before.attendance);
    expect(after.minutes).toEqual(before.minutes);
    await expect(panel.getByText(`SHA-256: ${first.sha256}`)).toBeVisible();

    // Ordinary convened teachers see the link, never filenames, emails or the import panel.
    await teacherPage.goto(`/organi/sedute/${meetingId}`);
    await expect(
      teacherPage.getByRole('link', { name: 'Partecipa alla riunione' }),
    ).toHaveAttribute('href', VIDEO_URL);
    await expect(teacherPage.getByRole('heading', { name: 'Presenti', exact: true })).toBeVisible();
    expect(await api(teacherPage, 'GET', reportPath, ConnectionReportListSchema)).toEqual({
      canManage: false,
      reports: [],
    });
    await expect(
      teacherPage.getByRole('region', { name: 'Resoconti dei collegamenti' }),
    ).toHaveCount(0);
    await expect(teacherPage.getByText(first.fileName, { exact: true })).toHaveCount(0);
    await expect(teacherPage.getByText('esterno@example.test', { exact: true })).toHaveCount(0);
    await expectAccessible(teacherPage);

    // Refresh compares the current roll call while preserving the saved connection snapshot.
    await api(page, 'POST', `${meetingPath}/attendance`, CreatedResponseSchema, {
      entries: [{ attendanceId: officeRow.id, present: false }],
      fromSheet: settings.attendance === 'paper',
    });
    await panel.getByRole('button', { name: 'Aggiorna il confronto con l’appello' }).click();
    await expect(mismatch).toContainText('Assente');
    const updated = await api(
      page,
      'GET',
      `${reportPath}/${first.id}`,
      ConnectionReportDetailSchema,
    );
    expect(updated.rows).toEqual(detail.rows);

    // Only the requested sheet is mounted, not the attendance sheet or minutes signatures.
    await page.evaluate(() => {
      window.print = () => window.dispatchEvent(new Event('beforeprint'));
    });
    await panel.getByRole('button', { name: 'Stampa il riepilogo dei collegamenti' }).click();
    const sheet = page.locator('.print-sheet');
    await expect(sheet).toHaveCount(1);
    await expect(sheet).toContainText(`Resoconto dei collegamenti: ${body.name}`);
    await expect(sheet).toContainText(first.sha256);
    await expect(sheet).toContainText('Microsoft Teams');
    await expect(sheet).toContainText('non verifica attenzione né modifica appello');
    await expect(sheet).toContainText('appello ATTUALE');
    await expect(sheet).not.toContainText('Foglio presenze:');
    await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    await expect(sheet).toHaveCount(0);

    await panel.getByRole('button', { name: 'Annulla il resoconto', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByLabel('Motivo')
      .fill('File riferito a una seduta di prova errata');
    await page.getByRole('button', { name: 'Conferma l’annullamento' }).click();
    await expect(
      panel.getByText(/Annullato il .*File riferito a una seduta di prova errata/),
    ).toBeVisible();
    await expect(panel.getByText('Collegamenti non verificati.')).toBeVisible();
    await expect(
      panel.getByRole('button', { name: 'Annulla il resoconto', exact: true }),
    ).toHaveCount(0);

    await importModel(page, connectionCsv(school.teacherEmail, 600), 'secondo-demo.csv');
    const history = await api(page, 'GET', reportPath, ConnectionReportListSchema);
    expect(history.reports).toHaveLength(2);
    const second = history.reports.find((r) => r.id !== first.id);
    if (!second) throw new Error('No second report');
    await pick(panel, 'Resoconto nello storico', first.id);
    await expect(
      panel.getByText(/Annullato il .*File riferito a una seduta di prova errata/),
    ).toBeVisible();
    await expect(panel.getByText(/Righe non abbinate: 3; righe duplicate: 2/)).toBeVisible();
    await pick(panel, 'Resoconto nello storico', second.id);
    await expect(panel.getByText('Resoconto attivo.', { exact: true })).toBeVisible();
    await expectAccessible(page);

    // Cancelling the meeting hides its link and import, but not independent report cancellation.
    await api(page, 'POST', `${meetingPath}/cancel`, CreatedResponseSchema, {
      reason: 'Seduta di prova annullata',
    });
    await page.reload();
    await expect(page.getByText('Seduta annullata: Seduta di prova annullata')).toBeVisible();
    await expect(link).toHaveCount(0);
    await expect(
      panel.getByRole('button', { name: 'Importa un resoconto', exact: true }),
    ).toHaveCount(0);
    await panel.getByRole('button', { name: 'Annulla il resoconto', exact: true }).click();
    await page
      .getByRole('dialog')
      .getByLabel('Motivo')
      .fill('Annullamento indipendente del resoconto');
    await page.getByRole('button', { name: 'Conferma l’annullamento' }).click();
    await expect(panel.getByText(/Annullato il .*Annullamento indipendente/)).toBeVisible();
    const cancelled = await api(
      page,
      'GET',
      `${reportPath}/${first.id}`,
      ConnectionReportDetailSchema,
    );
    expect(cancelled.rows).toEqual(detail.rows);
  } finally {
    await reader.close();
  }
});

test('il docente segretario importa da telefono anche dopo l’approvazione del verbale', async ({
  page,
  browser,
}) => {
  const school = demo();
  await signInWithPassword(page, school.secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  const context = await browser.newContext({
    baseURL: WEB_URL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const teacherPage = await context.newPage();
    await signInWithPassword(teacherPage, school.teacherEmail);
    await expect(teacherPage).toHaveURL(/\/oggi$/);
    const { body } = await prepareBody(page, teacherPage, 'secretary');
    const meeting = await api(page, 'POST', `/bodies/${body.id}/meetings`, CreatedResponseSchema, {
      scheduledAt: new Date(Date.now() + 10 * 86_400_000).toISOString(),
      place: 'Videoconferenza fittizia',
      onlineUrl: VIDEO_URL,
      agenda: ['Prova del segretario dell’organo'],
      notify: false,
    });
    const meetingPath = `/body-meetings/${meeting.id}`;
    await approveMinutes(page, meetingPath);
    await teacherPage.goto(`/organi/sedute/${meeting.id}`);
    await expect(teacherPage.getByText(/Verbale approvato il/)).toBeVisible();
    await expect(teacherPage.getByRole('link', { name: 'Partecipa alla riunione' })).toBeVisible();
    const before = await api(page, 'GET', meetingPath, BodyMeetingSchema);
    await importModel(teacherPage, connectionCsv(school.teacherEmail), 'segretario-demo.csv');
    const list = await api(
      teacherPage,
      'GET',
      `${meetingPath}/connection-reports`,
      ConnectionReportListSchema,
    );
    expect(list.canManage).toBe(true);
    expect(list.reports).toHaveLength(1);
    expect((await api(page, 'GET', meetingPath, BodyMeetingSchema)).attendance).toEqual(
      before.attendance,
    );
    await expectAccessible(teacherPage);
  } finally {
    await context.close();
  }
});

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

async function prepareBody(page: Page, teacherPage: Page, role: 'member' | 'secretary' = 'member') {
  const [year] = await api(page, 'GET', '/school-years', z.array(SchoolYearSchema));
  if (!year) throw new Error('No demo school year');
  const { user: teacher } = await api(teacherPage, 'GET', '/me', MeResponseSchema);
  const { user: office } = await api(page, 'GET', '/me', MeResponseSchema);
  const name = `Commissione collegamenti ${Date.now()}`;
  const body = await api(page, 'POST', '/bodies', CreatedResponseSchema, {
    schoolYearId: year.id,
    kind: 'committee',
    name,
  });
  for (const member of [
    { userId: teacher.id, displayName: teacher.displayName, role },
    { userId: office.id, displayName: office.displayName, role: 'member' },
    { displayName: 'Esperto fittizio senza account', role: 'member' },
  ]) {
    await api(page, 'POST', `/bodies/${body.id}/members`, CreatedResponseSchema, {
      ...member,
      startsOn: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date()),
    });
  }
  return { body: { ...body, name }, teacher, office };
}

async function approveMinutes(page: Page, meetingPath: string) {
  await api(page, 'POST', `${meetingPath}/minutes`, CreatedResponseSchema, {
    body: 'Verbale fittizio per la prova dei collegamenti.',
  });
  const meeting = await api(page, 'GET', meetingPath, BodyMeetingSchema);
  const version = meeting.minutes[0]?.version;
  if (!version) throw new Error('No demo minutes');
  await api(page, 'POST', `${meetingPath}/minutes/${version}/approve`, CreatedResponseSchema, {});
}

async function importModel(page: Page, csv: string, name: string) {
  const panel = page.getByRole('region', { name: 'Resoconti dei collegamenti' });
  await panel.getByRole('button', { name: 'Importa un resoconto', exact: true }).click();
  await panel.getByLabel('File CSV del resoconto').setInputFiles(csvFile(name, csv));
  await panel.getByRole('button', { name: 'Usa colonne del modello' }).click();
  await panel.getByRole('button', { name: 'Leggi le colonne' }).click();
  await confirmPreview(panel);
  await panel.getByRole('button', { name: 'Importa il resoconto', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Resoconto importato' })).toBeVisible();
  await expect(
    panel.getByRole('heading', {
      name: 'Appello attuale e collegamenti salvati all’importazione',
    }),
  ).toBeVisible();
}

async function confirmPreview(panel: Locator) {
  const confirmation = panel.getByRole('checkbox', { name: CONFIRMATION });
  await expect(confirmation).toBeEnabled();
  await confirmation.check({ force: true });
  await expect(
    panel.getByRole('button', { name: 'Importa il resoconto', exact: true }),
  ).toBeEnabled();
}

function csvFile(name: string, csv: string) {
  return { name, mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') };
}
