import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { API_URL, signIn, WEB_URL } from './demo-school';
import {
  demo,
  expectAccessible,
  fillDate,
  fillTime,
  pick,
  signInWithPassword,
  signInWithSpid,
} from './fixtures';

// Administration: circulars, protocol, albo, transparency, personnel desk, payments.
async function signOut(page: Page) {
  await page.context().clearCookies();
}

test('circolare: la segreteria scrive, il dirigente firma, il docente aderisce', async ({
  page,
}) => {
  const school = demo();
  await signInWithPassword(page, school.secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  await page.goto('/segreteria/circolari');
  await expect(page.getByText('Nessuna bozza.')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Nuova circolare' }).click();
  await page.getByLabel('Oggetto').fill('Sciopero del comparto scuola');
  await page.getByLabel('Testo').fill('È proclamato uno sciopero per l’intera giornata.');
  await pick(page, 'Adesione del personale', 'strike');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Invia al dirigente per la firma' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Bozza salvata' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sciopero del comparto scuola' })).toBeVisible();
  await expect(page.getByText('Firma del dirigente')).toBeVisible();
  await expectAccessible(page);
  await signOut(page);

  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/circolari');
  await page.getByRole('button', { name: 'Firma e pubblica' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /Circolare n\. \d+ firmata/ }),
  ).toBeVisible();
  const row = page.getByRole('row', { name: /Sciopero del comparto scuola/ });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: /^Chi manca/ }).click();
  await expect(page.getByRole('dialog').getByText(/hanno preso visione/)).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await signOut(page);

  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/comunicazioni');
  await page
    .getByRole('link', { name: /Sciopero del comparto scuola/ })
    .first()
    .click();
  await page.getByRole('button', { name: 'Non aderisco' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Dichiarazione registrata' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Non aderisco' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expectAccessible(page);
});

test('protocollo: carica il titolario, registra, cerca e annulla un documento', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/protocollo');
  await expectAccessible(page);
  const load = page.getByRole('button', { name: 'Carica il titolario' });
  if (await load.isVisible()) await load.click();
  await page.getByRole('button', { name: 'Registra un documento' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Mittente', { exact: true }).fill('Ufficio scolastico regionale');
  await dialog.getByLabel('Oggetto', { exact: true }).fill('Nota sulle prove INVALSI');
  await dialog.getByLabel('Protocollo del mittente (facoltativo)').fill('12345');
  await dialog.getByLabel(/^Documento/).setInputFiles({
    name: 'nota.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n% documento di prova\n%%EOF\n'),
  });
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Registra e dai il numero' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /Registrato con il numero/ }),
  ).toBeVisible();
  await page.getByPlaceholder(/Cerca per oggetto/).fill('INVALSI');
  const row = page.getByRole('row', { name: /Nota sulle prove INVALSI/ });
  const saved = page.waitForEvent('download');
  await row.getByRole('button', { name: /^Scarica il documento/ }).click();
  expect((await saved).suggestedFilename()).toMatch(/^protocollo-\d+-/);
  await row.getByRole('button', { name: /^Annulla la registrazione/ }).click();
  await page.getByLabel('Motivo').fill('Registrato due volte');
  await page.getByLabel(/^Autorizzazione/).fill('Decreto del DS n. 3');
  await page.getByRole('dialog').getByRole('button', { name: 'Annulla la registrazione' }).click();
  await expect(
    row.getByText('Annullato: Registrato due volte (Decreto del DS n. 3)'),
  ).toBeVisible();
  await expectAccessible(page);
});

test('protocollo: il registro di emergenza si apre, numera e si riporta nel protocollo', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/protocollo');
  // The register is on screen (its count shows once loaded) before looking for the titolario.
  await expect(page.getByText(/^Registrati nel \d{4}$/)).toBeVisible();
  const load = page.getByRole('button', { name: 'Carica il titolario' });
  if (await load.isVisible()) {
    await load.click();
    await expect(load).toBeHidden();
  }
  const close = page.getByRole('button', { name: 'Chiudi e riporta nel protocollo' });
  const reopen = page.getByRole('button', { name: 'Apri il registro di emergenza' });
  await expect(close.or(reopen)).toBeVisible();
  if (await close.isVisible()) {
    // Left open by an earlier run: closed first.
    await close.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Chiudi e riporta' }).click();
    await expect(reopen).toBeVisible();
  }
  await reopen.click();
  await page.getByRole('dialog').getByLabel('Causa').fill('Interruzione della rete');
  await page.getByRole('dialog').getByRole('button', { name: 'Apri il registro' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /Registro di emergenza n\./ }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Registra in emergenza' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Mittente', { exact: true }).fill('Ufficio scolastico regionale');
  await dialog.getByLabel('Oggetto', { exact: true }).fill('Nota urgente in emergenza');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Registra e dai il numero di emergenza' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Numero di emergenza E/ })).toBeVisible();
  await close.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Chiudi e riporta' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /documenti riportati nel protocollo/ }),
  ).toBeVisible();
  await page.getByPlaceholder(/Cerca per oggetto/).fill('Nota urgente in emergenza');
  await expect(
    page
      // The row of the ordinary register (the emergency table lists the same subject too).
      .getByRole('row', { name: /In emergenza E.*Nota urgente in emergenza/ })
      .first()
      .getByText(/^In emergenza E/),
  ).toBeVisible();
  await expectAccessible(page);
});

test('protocollo: il DS scrive i codici della segnatura, la registrazione ha timbro e XML', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/protocollo');
  const load = page.getByRole('button', { name: 'Carica il titolario' });
  if (await load.isVisible()) await load.click();
  await page.getByLabel('Codice IPA della scuola').fill('istsc_dev00001');
  await page.getByLabel('Codice dell’AOO').fill('AOO_DEV');
  await page.getByLabel('Codice del registro di protocollo').fill('REG_PROT');
  await page.getByRole('button', { name: 'Salva i codici' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Codici della segnatura salvati' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Registra un documento' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Mittente', { exact: true }).fill('Ufficio scolastico provinciale');
  await dialog.getByLabel('Oggetto', { exact: true }).fill('Nota sulla segnatura di prova');
  await dialog.getByRole('button', { name: 'Registra e dai il numero' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /segnatura istsc_dev00001 - AOO_DEV - REG_PROT/ }),
  ).toBeVisible();
  await page.getByPlaceholder(/Cerca per oggetto/).fill('segnatura di prova');
  const row = page.getByRole('row', { name: /Nota sulla segnatura di prova/ }).first();
  await expect(row.getByText(/Segnatura: istsc_dev00001 - AOO_DEV - REG_PROT/)).toBeVisible();
  const saved = page.waitForEvent('download');
  await row.getByRole('button', { name: /^Scarica il Segnatura.xml/ }).click();
  expect((await saved).suggestedFilename()).toMatch(/^segnatura-\d+-\d+\.xml$/);
  await expectAccessible(page);
});

/** The codice meccanografico the seed gives the school (apps/api/src/scripts/seed-dev.ts). */
const ministryCode = () => `DEV${demo().schoolId.slice(-7)}`;

test('albo: la segreteria pubblica, il pubblico legge senza accesso, il DS annulla', async ({
  page,
}) => {
  const school = demo();
  await signInWithPassword(page, school.secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  await page.goto('/segreteria/albo');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Pubblica un atto' }).click();
  const dialog = page.getByRole('dialog');
  await pick(dialog, 'Tipo di atto', 'call');
  await dialog.getByLabel('Oggetto').fill('Avviso per l’esperto del progetto teatro');
  await dialog.getByLabel('Documento').setInputFiles({
    name: 'avviso.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n% avviso di prova\n%%EOF\n'),
  });
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Pubblica', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: /Atto n\. .* pubblicato/ }),
  ).toBeVisible();
  const row = page.getByRole('row', { name: /progetto teatro/ });
  await expect(row.getByText('In pubblicazione')).toBeVisible();
  await signOut(page);

  await page.goto(`/scuole/${ministryCode()}/albo`);
  await expect(page.getByRole('heading', { name: 'Albo online', level: 1 })).toBeVisible();
  const publicRow = page.getByRole('row', { name: /progetto teatro/ });
  await expect(
    publicRow.getByRole('link', { name: /^Scarica \(\d+ kB\)\s?: atto / }),
  ).toBeVisible();
  await expectAccessible(page);

  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/albo');
  await page
    .getByRole('row', { name: /progetto teatro/ })
    .getByRole('button', { name: /^Annulla la pubblicazione/ })
    .click();
  await page.getByLabel('Motivo').fill('Avviso pubblicato per errore');
  await page.getByRole('button', { name: 'Annulla l’atto' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Pubblicazione annullata' }),
  ).toBeVisible();
});

test('albo: la presidenza sceglie i giorni di pubblicazione per tipo di atto', async ({ page }) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/albo');
  const block = page.getByRole('region', { name: 'Giorni di pubblicazione per tipo di atto' });
  const call = block.getByLabel('Bando o avviso (giorni)');
  await expect(call).toHaveValue('15');
  await call.fill('30');
  await expectAccessible(page);
  await block.getByRole('button', { name: 'Salva i giorni' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Giorni di pubblicazione salvati' }),
  ).toBeVisible();
  await expect(call).toHaveValue('30');
  // Back to the starting value, for the other tests.
  await call.fill('15');
  await block.getByRole('button', { name: 'Salva i giorni' }).click();
  await expect(block.getByRole('button', { name: 'Salva i giorni' })).toBeHidden();
});

test('trasparenza: il DS carica le sezioni e le aggiorna con la data', async ({ page }) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/trasparenza');
  await page.getByRole('button', { name: 'Carica le sezioni di legge' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Sezioni caricate' })).toBeVisible();
  await page.getByRole('button', { name: 'Aggiungi un contenuto' }).click();
  await page.getByLabel('Titolo').fill('Piano triennale dell’offerta formativa');
  await page.getByLabel('Testo (facoltativo)').fill('Il PTOF 2025-2028 approvato dal consiglio.');
  await page.getByRole('button', { name: 'Pubblica' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Sezione aggiornata' })).toBeVisible();
  await expect(page.getByText(/^Aggiornata il/).first()).toBeVisible();
  await expectAccessible(page);

  await signOut(page);
  await page.goto(`/scuole/${ministryCode()}/trasparenza`);
  await expect(
    page.getByRole('heading', { name: 'Piano triennale dell’offerta formativa' }),
  ).toBeVisible();
  await expectAccessible(page);
});

test('organigramma: la presidenza lo pubblica in Amministrazione trasparente (ORG-2)', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/organigramma');
  const block = page.locator('form').filter({ hasText: 'Incarichi da pubblicare' });
  const published = block.getByRole('checkbox', { name: /Pubblica l’organigramma/ });
  await expect(block.getByRole('checkbox', { name: 'Funzioni strumentali' })).toBeChecked();
  await expect(block.getByRole('checkbox', { name: 'Tutor PCTO' })).not.toBeChecked();
  await published.check({ force: true });
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Organigramma pubblico salvato' }),
  ).toBeVisible();
  await expectAccessible(page);

  await signOut(page);
  await page.goto(`/scuole/${ministryCode()}/trasparenza`);
  await expect(page.getByRole('heading', { name: /^Organigramma/ }).first()).toBeVisible();
  await expectAccessible(page);

  // Back as it was, for the other tests.
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/organigramma');
  await published.uncheck({ force: true });
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Organigramma pubblico salvato' }).last(),
  ).toBeVisible();
});

/** The next Monday-to-Friday after today, in Italy. */
function nextSchoolDay(): string {
  const d = new Date(
    `${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date())}T12:00:00Z`,
  );
  do d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

test('sportello: il docente chiede le ferie, il DS le accoglie e copre le ore', async ({
  page,
}) => {
  const school = demo();
  const day = nextSchoolDay();
  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/personale');
  await expect(page.getByText('Nessuna domanda.')).toBeVisible();
  await pick(page, 'Che cosa chiedi', 'holiday');
  await fillDate(page, 'Dal', day);
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Invia la domanda' }).click();
  await expect(page.getByRole('status').filter({ hasText: /protocollo \d+\/\d{4}/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Ferie/ }).getByText('In attesa')).toBeVisible();
  await signOut(page);

  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/personale');
  await expectAccessible(page);
  await page.getByRole('button', { name: /^Accogli la domanda di/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Domanda accolta' })).toBeVisible();
  await page.getByRole('link', { name: 'Vedi le ore scoperte' }).click();
  await expect(page.getByRole('heading', { name: 'Ore scoperte' })).toBeVisible();
  // A click on a name and a confirmation: the hour stays, with its substitute, to take back.
  const first = page.getByRole('group', { name: /^Chi copre la / }).first();
  await expect(first).toBeVisible();
  await expectAccessible(page);
  const given = page.getByRole('button', { name: /^Togli la supplenza / });
  const before = await given.count();
  await first.getByRole('button').first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Copri' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Ora coperta' })).toBeVisible();
  await expect(given).toHaveCount(before + 1);
});

test('supplenze: la presidenza sceglie i criteri e i tipi di ora a disposizione', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/supplenze');
  await page.getByRole('button', { name: 'Usa i tipi suggeriti' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Tipi suggeriti aggiunti' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Sposta giù: Ora «D» del sostegno' }).click();
  // The new place is said, not only seen (A11Y-14).
  await expect(
    page.getByRole('status').filter({ hasText: /^Ora «D» del sostegno spostato al \d+° posto$/ }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sposta su: Ora «D» del sostegno' })).toBeEnabled();
  await page.getByRole('button', { name: 'Non usare: Meno supplenze nel mese' }).click();
  await page.getByRole('button', { name: 'Salva i criteri' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Criteri salvati' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Usa: Meno supplenze nel mese' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Usa: Meno supplenze nel mese' }).click();
  await page.getByRole('button', { name: 'Salva i criteri' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Criteri salvati' }).last(),
  ).toBeVisible();
});

test('supplenze: la presidenza sceglie chi vede il foglio del giorno (SUB-9)', async ({ page }) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/supplenze');
  const block = page.getByRole('region', { name: 'Foglio per i collaboratori scolastici' });
  await expect(block.getByRole('checkbox', { name: 'Collaboratore scolastico' })).toBeChecked();
  await block.getByRole('checkbox', { name: /Classe vigilata da me/ }).check({ force: true });
  await block.getByRole('checkbox', { name: /Collegamenti senza account/ }).check({ force: true });
  await block.getByRole('button', { name: 'Salva il foglio' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelte salvate' })).toBeVisible();
  // The demo school has no plessi: the block says where to add them.
  await expect(block.getByText(/La scuola non ha plessi/)).toBeVisible();
  await expectAccessible(page);
});

test('supplenze: la scuola sceglie registro, foglio o tutti e due per le firme (SUB-7)', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/supplenze');
  await expect(page.getByRole('heading', { name: 'Firme delle supplenze' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Foglio firmato' })).toBeVisible();
  await pick(page, 'Presa visione della supplenza', 'register');
  await pick(page, 'Firma dell’ora', 'register');
  await page.getByRole('button', { name: 'Salva le scelte' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelte salvate' })).toBeVisible();
  // Register only: the sheet is a list for the front desk, nothing to attach.
  await expect(page.getByRole('button', { name: 'Elenco per la portineria' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Foglio firmato' })).toHaveCount(0);
  await expectAccessible(page);
  await pick(page, 'Presa visione della supplenza', 'both');
  await pick(page, 'Firma dell’ora', 'both');
  await page.getByRole('button', { name: 'Salva le scelte' }).click();
  await expect(page.getByRole('button', { name: 'Foglio firme' })).toBeVisible();
});

test('supplenze: la segreteria segna «firmato sul foglio» e toglie il segno (SUB-7)', async ({
  page,
}) => {
  await signInWithPassword(page, demo().secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  await page.getByRole('link', { name: 'Supplenze', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Supplenze del giorno' })).toBeVisible();
  // The cover dashboard is the presidenza's: the office does not see it.
  await expect(page.getByRole('heading', { name: 'Ore scoperte' })).toHaveCount(0);
  const where = '3ª ora in';
  await page
    .getByRole('button', { name: new RegExp(`Segna firmato sul foglio la ${where}`) })
    .click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Segnata come firmata sul foglio' }),
  ).toBeVisible();
  await expectAccessible(page);
  await page
    .getByRole('button', { name: new RegExp(`Togli il segno «firmato sul foglio» della ${where}`) })
    .click();
  await page.getByLabel('Motivo').fill('Firma messa sulla riga sbagliata');
  await page.getByRole('dialog').getByRole('button', { name: 'Annulla l’atto' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Segno annullato' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: new RegExp(`Segna firmato sul foglio la ${where}`) }),
  ).toBeVisible();
});

// After «sportello»: the teacher's holiday leaves hours of 4ª B to cover on the next school day.
test('supplenze: un’ora senza supplente e le scelte delle ore senza supplente (SUB-8)', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto(`/segreteria/supplenze?data=${nextSchoolDay()}`);
  await expect(page.getByRole('heading', { name: 'Ore scoperte' })).toBeVisible();

  // «Senza supplente»: an anticipation, a late entry or an early exit, confirmed in a dialog.
  const without = page.getByRole('group', { name: 'Senza supplente' }).first();
  await expect(without).toBeVisible();
  await expectAccessible(page);
  await without.getByRole('button').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/le famiglie e gli studenti della classe/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByRole('status').filter({ hasText: /confermat/ })).toBeVisible();
  // The hour is solved: it stays in the list, with its button to take it back.
  await expect(
    page.getByRole('button', { name: /^Togli (la supplenza|la entrata|la uscita)/ }).first(),
  ).toBeVisible();

  // «Ore senza supplente»: the presidenza changes the choices and puts them back.
  const block = page.getByRole('region', { name: 'Ore senza supplente' });
  await block.getByRole('checkbox', { name: /Uscite anticipate/ }).uncheck({ force: true });
  await pick(block, 'Chi anticipa firma l’ora', 'substitute');
  await page.getByRole('button', { name: 'Salva le scelte' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelte salvate' })).toBeVisible();
  await expect(block.getByRole('checkbox', { name: /Uscite anticipate/ })).not.toBeChecked();
  await expectAccessible(page);
  await block.getByRole('checkbox', { name: /Uscite anticipate/ }).check({ force: true });
  await pick(block, 'Chi anticipa firma l’ora', 'own_subject');
  await page.getByRole('button', { name: 'Salva le scelte' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelte salvate' }).last()).toBeVisible();
});

test('strumenti: la presidenza registra il compositore, il docente lo collega (PRV-2)', async ({
  page,
}) => {
  const school = demo();
  const redirect = 'https://verifiche.example.it/registro';
  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  await page.getByRole('button', { name: 'Registra uno strumento' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome').fill('Verifiche');
  await dialog.getByLabel('Indirizzi di ritorno, uno per riga').fill(redirect);
  await dialog.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Strumento registrato' })).toBeVisible();
  const clientId = (
    await page.locator('code').filter({ hasText: 'apc_' }).first().textContent()
  )?.trim();
  expect(clientId).toMatch(/^apc_/);
  await expectAccessible(page);
  await signOut(page);

  await signInWithPassword(page, school.teacherEmail);
  await page.waitForURL(/\/oggi$/);
  // The tool is not reachable in the test: its page answers with the address it was sent to.
  await page.route('https://verifiche.example.it/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<p>Strumento</p>' }),
  );
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: clientId ?? '',
    redirect_uri: redirect,
    scope: 'assessments.read grade_proposals.write',
    state: 'xyz',
    code_challenge: 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    code_challenge_method: 'S256',
  });
  await page.goto(`/collega?${query}`);
  await expect(page.getByRole('heading', { name: 'Verifiche' })).toBeVisible();
  await expect(page.getByText('Mandare voti proposti')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Consenti', exact: true }).click();
  await page.waitForURL(/verifiche\.example\.it\/registro\?code=.+&state=xyz/);
  await page.goto('/strumenti');
  await expect(page.getByText('Nessun voto da confermare.')).toBeVisible();
  // The tool the school registered is in the list, with where it opens (TOOL-3).
  const tool = page
    .getByRole('list', { name: 'Strumenti' })
    .getByRole('listitem')
    .filter({
      has: page.getByRole('heading', { name: 'Verifiche' }),
    });
  await expect(
    tool.getByRole('link', { name: 'Apri Verifiche (in una nuova scheda)' }),
  ).toHaveAttribute('href', 'https://verifiche.example.it/');
  await expectAccessible(page);
});

test('parametri: la presidenza sceglie per quanti giorni si corregge l’argomento', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const days = page.getByLabel('Giorni dopo la lezione in cui si può ancora correggere');
  await expect(days).toHaveValue('0');
  await days.fill('2');
  await days.press('Enter');
  await expect(
    page.getByRole('status').filter({ hasText: 'Correzione degli argomenti salvata' }),
  ).toBeVisible();
  await expect(days).toHaveValue('2');
  await expectAccessible(page);
  await days.fill('0');
  await days.press('Enter');
  await expect(
    page.getByRole('status').filter({ hasText: 'Correzione degli argomenti salvata' }).last(),
  ).toBeVisible();
});

test('parametri: la presidenza sceglie le regole della rinuncia ai corsi di recupero', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const days = page.getByLabel('Giorni dalla chiusura dello scrutinio finale per dichiarare');
  await expect(days).toHaveValue('');
  await days.fill('15');
  await days.press('Enter');
  const saved = page
    .getByRole('status')
    .filter({ hasText: 'Regole della rinuncia al corso salvate' });
  await expect(saved).toBeVisible();
  await expect(days).toHaveValue('15');
  await expectAccessible(page);
  await days.fill('');
  await days.press('Enter');
  await expect(saved.last()).toBeVisible();
});

test('parametri: la presidenza sceglie quali documenti da firmare si avvisano', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const block = page.getByRole('group', {
    name: 'Avvisa chi firma quando è approvata una versione di',
  });
  const pei = block.getByRole('checkbox', { name: 'PEI' });
  await expect(pei).toBeChecked();
  await pei.uncheck({ force: true });
  await block.locator('xpath=..').getByRole('button', { name: 'Salva' }).click();
  const saved = page
    .getByRole('status')
    .filter({ hasText: 'Avvisi dei documenti da firmare salvati' });
  await expect(saved).toBeVisible();
  await expect(pei).not.toBeChecked();
  await expectAccessible(page);
  await pei.check({ force: true });
  await block.locator('xpath=..').getByRole('button', { name: 'Salva' }).click();
  await expect(saved.last()).toBeVisible();
});

test('parametri: la presidenza sceglie chi firma i piani degli studenti maggiorenni (PLAN-5)', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  await expect(
    page.getByRole('heading', { name: 'Firma dei piani degli studenti maggiorenni' }),
  ).toBeVisible();
  const block = page.locator('form').filter({ hasText: 'figlio maggiorenne' });
  await pick(block, 'Chi firma il piano di uno studente maggiorenne', 'student');
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Firma dei piani salvata' }),
  ).toBeVisible();
  await expectAccessible(page);
  await pick(block, 'Chi firma il piano di uno studente maggiorenne', 'student_and_guardians');
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Firma dei piani salvata' }).last(),
  ).toBeVisible();
});

test('colloqui generali: la presidenza sceglie la regola e apre un pomeriggio', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/colloqui');
  await page
    .getByLabel('Colloqui con lo stesso docente, per ogni figlio, in un pomeriggio')
    .fill('2');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelta salvata' })).toBeVisible();
  await expect(page.getByLabel('Colloqui per docente e per figlio')).toHaveValue('2');
  await page.getByRole('button', { name: 'Pubblica' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Pomeriggio dei colloqui pubblicato' }),
  ).toBeVisible();
  await expect(page.getByText('al più 2 colloqui con lo stesso docente')).toBeVisible();
  await expectAccessible(page);
  await page
    .getByLabel('Colloqui con lo stesso docente, per ogni figlio, in un pomeriggio')
    .fill('1');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelta salvata' }).last()).toBeVisible();
});

test('convocazioni: la segreteria importa una graduatoria, convoca e registra l’accettazione (PERS-9)', async ({
  page,
}) => {
  // A tax code and an address of their own at each run: an account is created on acceptance.
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const pick = () => letters[Math.floor(Math.random() * letters.length)];
  const taxCode = `${Array.from({ length: 6 }, pick).join('')}85M41H501${pick()}`;
  const email = `supplente.${Date.now()}@example.test`;
  await signInWithPassword(page, demo().secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  await page.goto('/segreteria/convocazioni');
  await page
    .getByLabel('Oppure incolla le righe')
    .fill(
      `graduatoria;fascia;posizione;cognome;nome;codice_fiscale;email\nA-12;1;1;Supplente;Anna;${taxCode};${email}`,
    );
  await page.getByRole('button', { name: 'Anteprima' }).click();
  await expect(page.getByText('Tutto in ordine: premi «Importa».')).toBeVisible();
  await page.getByRole('button', { name: 'Importa' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Importate 1 graduatoria' }),
  ).toBeVisible();
  await page.getByLabel(/^Motivo/).fill('Sostituzione del titolare');
  await page.getByRole('button', { name: 'Apri il posto' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Posto aperto' })).toBeVisible();
  await page.getByRole('button', { name: 'Convoca', exact: true }).first().click();
  // Emails go out protocolled: a confirmation first (A11Y-10).
  await page.getByRole('dialog').getByRole('button', { name: 'Convoca gli aspiranti' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Convocato un aspirante' }),
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Accetta' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Registra l’accettazione' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Assunzione registrata' })).toBeVisible();
});

test('pagamenti: avviso per la classe, un pagamento, la famiglia vede il suo', async ({
  page,
  context,
}) => {
  await signInWithPassword(page, demo().secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  await page.goto('/segreteria/pagamenti');
  await expect(page.getByText('Nessun avviso per questa classe.')).toBeVisible();
  await page.getByRole('button', { name: 'Nuovo avviso' }).click();
  await page.getByLabel(/^Causale/).fill('Contributo volontario 2026/27');
  await page.getByLabel('Importo in euro').fill('25,50');
  await fillDate(page, 'Scadenza', nextSchoolDay());
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Crea gli avvisi' }).click();
  // The summary before sending (A11Y-10).
  await expect(page.getByRole('dialog').getByText(/^7 avvisi da 25,50/)).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByRole('status').filter({ hasText: '7 avvisi creati' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^Aggiorna lo stato dell’avviso di .*Bruni/ }),
  ).toBeVisible();
  const simulate = page.getByRole('button', { name: /^Simula il pagamento di .*Bruni/ });
  if (await simulate.count()) {
    await simulate.click();
    await expect(page.getByRole('status').filter({ hasText: 'Pagamento simulato' })).toBeVisible();
  } else {
    // A production build (`next start`) hides «Simula»: the fake driver is asked through the API,
    // the same call the button makes.
    const office = await signIn(demo().secretaryEmail, demo().schoolId);
    const { notices } = await office.get<{ notices: { id: string; studentName: string }[] }>(
      `/classes/${demo().classId}/payment-notices`,
    );
    const bruni = notices.find((n) => /Bruni/.test(n.studentName));
    expect(bruni).toBeTruthy();
    await office.post(`/payment-notices/${bruni?.id}/simulate-payment`, {});
    await page.reload();
  }
  await expect(
    page.getByRole('row', { name: /Bruni/ }).getByText('Pagato', { exact: true }),
  ).toBeVisible();
  await expectAccessible(page);
  await signOut(page);

  // The dirigente sets the codice fiscale of the school: from now on the notice prints (PAG-3).
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/pagamenti');
  await page.getByLabel('Codice fiscale della scuola (11 cifre)').fill('80012345678');
  await page.getByRole('button', { name: 'Salva', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Dati dell’avviso salvati' }).last(),
  ).toBeVisible();
  await signOut(page);

  await signInWithSpid(context, demo().guardianCookie);
  await page.goto('/');
  await expect(page).toHaveURL(/\/famiglia\/stu_/);
  await page.getByRole('link', { name: 'Pagamenti' }).first().click();
  await expect(page.getByRole('heading', { name: 'Pagamenti', level: 1 })).toBeVisible();
  await expect(page.getByText('Contributo volontario 2026/27')).toBeVisible();
  await expect(page.getByText('25,50 €')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Apri l’avviso «Contributo volontario 2026/27»' }).click();
  const notice = page.getByRole('dialog');
  await expect(notice.getByRole('img', { name: /^Codice QR dell’avviso/ })).toBeVisible();
  await expect(notice.getByText('80012345678')).toBeVisible();
  await expect(notice.getByRole('button', { name: 'Scarica il PDF da stampare' })).toBeVisible();
  await expectAccessible(page);
});

test('organi: consiglio di classe convocato, presenze, verbale per punto e delibera', async ({
  page,
}) => {
  const school = demo();
  await signInWithPassword(page, school.secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  await page.goto('/organi');
  await page.getByRole('button', { name: 'Nuovo organo' }).click();
  await page.getByLabel('Nome').fill('Consiglio della 4ª B');
  await page.getByRole('button', { name: 'Crea', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Organo creato' })).toBeVisible();
  await signOut(page);

  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/organi');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Convoca: Consiglio della 4ª B' }).click();
  const day = new Date(Date.now() + 8 * 86_400_000).toISOString().slice(0, 10);
  const convene = page.getByRole('dialog');
  await fillDate(convene, 'Giorno', day);
  await convene.getByLabel('Luogo').fill('Aula 12');
  await convene
    .getByLabel(/^Ordine del giorno/)
    .fill('Lettura del verbale precedente\nAndamento didattico e disciplinare');
  await page.getByRole('button', { name: 'Convoca', exact: true }).click();
  await expect(page).toHaveURL(/\/organi\/sedute\//);
  await expect(page.getByRole('heading', { name: 'Presenti' })).toBeVisible();
  // Who leaves early or arrives late is recorded at an item (DEL-2).
  await expect(page.getByRole('columnheader', { name: 'Esce prima del punto' })).toBeVisible();
  await page.getByRole('button', { name: 'Registra le presenze' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Presenze registrate' })).toBeVisible();

  await page.getByRole('button', { name: '2. Andamento didattico e disciplinare' }).click();
  await page
    .getByLabel('Verbale del punto 2')
    .fill('Il consiglio rileva un andamento nel complesso regolare.');
  await page.getByRole('button', { name: 'Salva il verbale' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Verbale salvato' })).toBeVisible();
  await page.getByRole('button', { name: 'Registra una delibera su questo punto' }).click();
  await page.getByLabel('Oggetto della delibera').fill('Sportello di Matematica');
  await page.getByLabel('Testo').fill('Si attiva uno sportello di Matematica il martedì.');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Registra la delibera' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Delibera n\. 1/ })).toBeVisible();
  // Signing approves the minutes (HYB-7): here the office records the signed sheet.
  await page.getByRole('button', { name: 'Firmato su carta' }).click();
  await page.getByRole('button', { name: 'Registra la firma su carta' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Firma su carta registrata' }),
  ).toBeVisible();
  await expect(page.getByText(/Verbale approvato il/)).toBeVisible();
  await expectAccessible(page);
});

test('PFI: la segreteria nomina il tutor, il tutor scrive e registra l’approvazione, la famiglia firma', async ({
  page,
  context,
}) => {
  const school = demo();
  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/pfi');
  await expect(page.getByText('Nessun tutor nominato.')).toBeVisible();
  await page.getByRole('button', { name: 'Nomina un tutor' }).click();
  const dialog = page.getByRole('dialog');
  const student = await dialog
    .locator('select[name=studentId] option', { hasText: 'Verdi Giulia' })
    .getAttribute('value');
  await pick(dialog, 'Studente', student ?? '');
  const tutor = await dialog
    .locator('select[name=teacherId] option', { hasText: 'Rossi' })
    .first()
    .getAttribute('value');
  await pick(dialog, 'Docente tutor', tutor ?? '');
  await dialog.getByRole('button', { name: 'Nomina' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Tutor nominato' })).toBeVisible();
  await signOut(page);

  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/pfi');
  await expect(
    page.getByRole('heading', { name: /Progetto formativo di Giulia Verdi/ }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Nuova versione del PFI' }).click();
  await page.getByLabel(/^Bilancio personale iniziale/).fill('Ama la cucina, lavora in gruppo.');
  await page.getByLabel(/^Obiettivi formativi/).fill('Rinforzare il calcolo con le frazioni.');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Salva la nuova versione' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Nuova versione salvata' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Registra l’approvazione' }).first().click();
  await page.getByRole('button', { name: 'Registra l’approvazione' }).last().click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Approvazione registrata' }),
  ).toBeVisible();
  await expectAccessible(page);
  await signOut(page);

  await signInWithSpid(context, school.guardianCookie);
  await page.goto('/');
  await expect(page).toHaveURL(/\/famiglia\/stu_/);
  await page.getByRole('link', { name: 'PEI, PDP e PFI' }).click();
  await page.getByRole('button', { name: 'PFI v1' }).click();
  await page.getByRole('button', { name: 'Firmo' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Firma registrata' })).toBeVisible();
  // HYB-6: each signer with where they signed, the plan «firmato» under the school's rule.
  await expect(
    page.getByRole('row', { name: /Maria Verdi.*firmato nel registro il/ }),
  ).toBeVisible();
  await expect(page.getByText(/: firmato\./)).toBeVisible();
  await expectAccessible(page);
});

test('documenti: il programma svolto parte dagli argomenti firmati e il DS lo approva', async ({
  page,
}) => {
  const school = demo();
  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/documenti');
  await expectAccessible(page);
  await page
    .getByRole('button', { name: 'Comincia: Programma svolto, 4ª B Storia dell’arte' })
    .click();
  await expect(page.getByRole('status').filter({ hasText: 'Bozza preparata' })).toBeVisible();
  const text = page.getByRole('textbox', { name: 'Testo', exact: true });
  await expect(text).toHaveValue(/Partenone/);
  await text.fill(`${await text.inputValue()}\n\nRipasso finale.`);
  await page.getByRole('button', { name: 'Salva una nuova versione' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Nuova versione salvata' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Consegna' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Documento consegnato' })).toBeVisible();
  await expectAccessible(page);
  await signOut(page);

  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/documenti');
  await page.getByRole('heading', { name: 'Consegnati, da approvare' }).waitFor();
  await page.getByRole('button', { name: 'Apri', exact: true }).first().click();
  await page.getByRole('button', { name: 'Approva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Documento approvato' })).toBeVisible();
});

test('messaggi: la famiglia scrive a un docente, il docente risponde', async ({
  page,
  context,
}) => {
  const school = demo();
  // Messages are allowed only in the school's hours: open them all day for the test.
  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/messaggi');
  await page.getByRole('button', { name: 'Orari dei messaggi' }).click();
  for (const day of ['Sabato', 'Domenica']) await page.getByLabel(day).check({ force: true });
  await fillTime(page, 'Dalle', '00:00');
  await fillTime(page, 'Alle', '23:59');
  await page.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Orari salvati' })).toBeVisible();
  await signOut(page);

  await signInWithSpid(context, school.guardianCookie);
  await page.goto('/');
  await expect(page).toHaveURL(/\/famiglia\/stu_/);
  await page.getByRole('link', { name: 'Messaggi' }).first().click();
  await expect(page.getByText('Nessun messaggio.')).toBeVisible();
  await page.getByRole('button', { name: 'Scrivi a un docente' }).click();
  const to = await page
    .locator('select[name=staffId] option', { hasText: 'Rossi' })
    .first()
    .getAttribute('value');
  await pick(page, 'A chi', to ?? '');
  await page.getByLabel('Oggetto').fill('Certificato medico');
  await page.getByLabel('Messaggio').fill('Giulia ha portato il certificato in segreteria.');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Invia', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Messaggio inviato' })).toBeVisible();
  await expect(page.getByText('Non ancora letto')).toBeVisible();
  await signOut(page);

  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/messaggi');
  await page.getByRole('button', { name: 'Certificato medico' }).click();
  await page.getByLabel('Rispondi').fill('Grazie, lo vedo.');
  await page.getByRole('button', { name: 'Invia', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Messaggio inviato' })).toBeVisible();
  await expectAccessible(page);
  await signOut(page);

  await signInWithSpid(context, school.guardianCookie);
  await page.goto('/');
  await page.getByRole('link', { name: 'Messaggi' }).first().click();
  await page.getByRole('button', { name: 'Certificato medico' }).click();
  await expect(page.getByText('Grazie, lo vedo.')).toBeVisible();
  await expect(page.getByText(/^Letto /)).toBeVisible();
});

test('uscita: il docente propone, il DS approva, la famiglia autorizza, la segreteria fa gli avvisi', async ({
  page,
  context,
}) => {
  const school = demo();
  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/uscite');
  await expect(page.getByText('Nessuna uscita in programma.')).toBeVisible();
  await page.getByRole('button', { name: 'Proponi un’uscita' }).click();
  const propose = page.getByRole('dialog');
  await propose.getByLabel('Titolo').fill('Visita al Museo Egizio');
  await propose.getByLabel('Destinazione').fill('Torino');
  await expectAccessible(page);
  await propose.getByRole('button', { name: 'Proponi' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Uscita proposta' })).toBeVisible();
  await page.getByRole('button', { name: 'Chiedi l’autorizzazione alle famiglie' }).click();
  await page.getByRole('button', { name: 'Invia la richiesta' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Richiesta inviata' })).toBeVisible();
  await page.getByRole('button', { name: 'Aggiungi un accompagnatore' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Aggiungi' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Accompagnatore aggiunto' }),
  ).toBeVisible();
  await expectAccessible(page);
  await signOut(page);

  await signInWithSpid(context, school.guardianCookie);
  await page.goto('/');
  await expect(page).toHaveURL(/\/famiglia\/stu_/);
  await expect(page.getByText('Visita al Museo Egizio').first()).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Autorizzo', exact: true }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Autorizzazione registrata' }),
  ).toBeVisible();
  await expect(page.getByText('Autorizzato', { exact: true })).toBeVisible();
  await page.context().clearCookies();

  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/uscite');
  await page.getByRole('button', { name: 'Visita al Museo Egizio' }).click();
  // The companion signed the sheet of the duty of supervision (HYB-2): recorded, then approved.
  await page.getByRole('button', { name: /^Foglio firmato da / }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Registra il foglio' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Foglio registrato' })).toBeVisible();
  await page.getByRole('button', { name: 'Approva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Uscita approvata' })).toBeVisible();
  await signOut(page);

  await signInWithPassword(page, school.secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  await page.goto('/segreteria/moduli');
  const form = page.getByRole('row', { name: /Museo Egizio/ });
  await expect(form).toContainText('1 sì');
  await form.getByRole('button', { name: 'Risposte' }).click();
  await expect(page.getByRole('dialog').getByText('Accettato', { exact: true })).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('Escape');
  await page.goto('/segreteria/pagamenti');
  await page.getByRole('button', { name: 'Nuovo avviso' }).click();
  await page.getByRole('button', { name: 'Partecipanti di un’uscita' }).click();
  await page.getByLabel(/^Causale/).fill('Quota uscita al Museo Egizio');
  await page.getByLabel('Importo in euro').fill('18');
  await fillDate(page, 'Scadenza', nextSchoolDay());
  await page.getByRole('button', { name: 'Crea gli avvisi' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Conferma' }).click();
  await expect(page.getByRole('status').filter({ hasText: /avvis[oi] creat/ })).toBeVisible();
  await page.goto('/uscite');
  await page.getByRole('button', { name: 'Visita al Museo Egizio' }).click();
  await expect(page.getByText('Autorizzato', { exact: true })).toBeVisible();
});

test('calendario e parametri: la presidenza aggiunge una chiusura e vede i parametri', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/calendario');
  await expect(page.getByRole('heading', { name: 'Festività nazionali' })).toBeVisible();
  await expectAccessible(page);
  await pick(page, 'Tipo', 'vacation');
  await page.getByLabel('Descrizione').fill('Vacanze di Pasqua');
  await fillDate(page, 'Dal', '2027-03-25');
  await fillDate(page, 'Al (vuoto = un giorno)', '2027-03-30');
  await page.getByRole('button', { name: 'Aggiungi la chiusura' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Chiusura aggiunta' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Vacanze di Pasqua/ })).toBeVisible();
  await page.goto('/segreteria/parametri');
  await expect(page.getByRole('heading', { name: 'Scadenze di PEI, PDP e PFI' })).toBeVisible();
  await expectAccessible(page);
  // CONF-9: the regulations set another notice for the Consiglio d’istituto; then back to none.
  const notice = page.locator('form').filter({ hasText: 'Preavviso della scuola, in giorni' });
  const councilNotice = notice.getByLabel('Consiglio d’istituto', { exact: true });
  for (const value of ['7', '']) {
    await councilNotice.fill(value);
    await notice.getByRole('button', { name: 'Salva il preavviso' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Preavviso delle convocazioni salvato' }).last(),
    ).toBeVisible();
    await expect(councilNotice).toHaveValue(value);
  }
  // CONF-3: the school decides how whoever has not chosen is notified, then goes back.
  const absenceByEmail = 'Un’assenza, un ritardo o un’uscita, Email';
  await pick(page, absenceByEmail, 'immediate');
  await expect(
    page.getByRole('status').filter({ hasText: 'Notifiche della scuola salvate' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: new RegExp(`${absenceByEmail}$`) })).toContainText(
    'Subito',
  );
  await expect(page.getByText('Suggerito: Nel riepilogo del giorno')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Torna ai suggerimenti del registro' }).click();
  await expect(page.getByRole('button', { name: new RegExp(`${absenceByEmail}$`) })).toContainText(
    'Nel riepilogo del giorno',
  );
  // CONF-4: the head of a plesso may write to it; then back to the rule before.
  const publishers = page.locator('form').filter({ hasText: 'A un plesso' });
  await pick(publishers, 'A un plesso', 'site_head');
  await page.getByRole('button', { name: 'Salva chi pubblica' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Regole delle comunicazioni salvate' }),
  ).toBeVisible();
  // A teacher now finds «Un plesso» in «Nuova comunicazione»; the API checks the assignment.
  await signOut(page);
  await signInWithPassword(page, demo().teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/comunicazioni/nuova');
  await expect(page.getByRole('radio', { name: 'Un plesso' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Tutta la scuola' })).toHaveCount(0);
  await expectAccessible(page);
  await signOut(page);
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  await pick(publishers, 'A un plesso', 'admin');
  await page.getByRole('button', { name: 'Salva chi pubblica' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Regole delle comunicazioni salvate' }).last(),
  ).toBeVisible();
  // CONF-8: the school chooses which registers of deliberations the whole staff reads.
  const registers = page.getByRole('group', {
    name: 'Registri delle delibere che legge tutto il personale',
  });
  const department = registers.getByRole('checkbox', { name: 'Dipartimento' });
  await expect(registers.getByRole('checkbox', { name: 'Collegio dei docenti' })).toBeChecked();
  await expect(department).not.toBeChecked();
  const save = page
    .locator('form')
    .filter({ has: registers })
    .getByRole('button', { name: 'Salva' });
  await department.check({ force: true });
  await save.click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Regole degli organi salvate' }),
  ).toBeVisible();
  await page.reload();
  await expect(department).toBeChecked();
  await department.uncheck({ force: true });
  await save.click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Regole degli organi salvate' }).last(),
  ).toBeVisible();
});

test('parametri: il dirigente sceglie come si numera il registro di emergenza', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const block = page.getByRole('region', { name: 'Registro di protocollo di emergenza' });
  await expect(block.getByLabel('Prefisso dei numeri')).toHaveValue('E');
  await pick(block, 'Numerazione', 'register');
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Scelte sul registro di emergenza salvate' }),
  ).toBeVisible();
  await expectAccessible(page);
  await pick(block, 'Numerazione', 'year');
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Scelte sul registro di emergenza salvate' }).last(),
  ).toBeVisible();
});

test('parametri: il dirigente sceglie chi decide ferie e permessi del personale', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const block = page.getByRole('region', { name: 'Chi decide ferie e permessi' });
  await expect(block.getByText('Profili ATA che passano dal DSGA')).toBeVisible();
  await pick(block, 'Domande del personale ATA', 'principal');
  await expect(block.getByText('Il dirigente decide per tutto il personale ATA.')).toBeVisible();
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelta salvata' })).toBeVisible();
  await expectAccessible(page);
  await pick(block, 'Domande del personale ATA', 'dsga');
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelta salvata' }).last()).toBeVisible();
  // PERS-1: the principal may be told too of the requests delegated to the vicario.
  const told = block.getByRole('checkbox', { name: /Avvisa anche il dirigente/ });
  await expect(told).toBeDisabled();
  await pick(block, 'Domande dei docenti', 'deputy');
  await told.check({ force: true });
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelta salvata' }).last()).toBeVisible();
  await page.reload();
  await expect(
    page
      .getByRole('region', { name: 'Chi decide ferie e permessi' })
      .getByRole('checkbox', { name: /Avvisa anche il dirigente/ }),
  ).toBeChecked();
  await block.getByRole('checkbox', { name: /Avvisa anche il dirigente/ }).uncheck({ force: true });
  await pick(block, 'Domande dei docenti', 'principal');
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelta salvata' }).last()).toBeVisible();
});

test('deleghe: il dirigente sceglie a chi delegare e vede le deleghe in «Ferie e permessi»', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const settings = page.getByRole('region', { name: 'Deleghe del dirigente' });
  await expect(settings.getByText('Chi può ricevere una delega')).toBeVisible();
  await settings.getByText('L’atto di delega deve avere il numero di protocollo').click();
  await settings.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelta salvata' })).toBeVisible();
  await settings.getByText('L’atto di delega deve avere il numero di protocollo').click();
  await settings.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Scelta salvata' }).last()).toBeVisible();
  await page.goto('/segreteria/personale');
  const block = page.getByRole('region', { name: 'Deleghe del dirigente' });
  await expect(block.getByText('Nuova delega')).toBeVisible();
  await expectAccessible(page);
});

test('parametri: la presidenza sceglie da quando uno studente è vicino al limite di assenze', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const share = page.getByLabel(/«Vicino al limite» da questa quota/);
  await expect(share).toHaveValue('80');
  const form = page.locator('form').filter({ has: share });
  for (const value of ['70', '80']) {
    await share.fill(value);
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Soglie di assenze e rischio salvate' }).last(),
    ).toBeVisible();
    await expect(page.getByLabel(/«Vicino al limite» da questa quota/)).toHaveValue(value);
  }
  await expectAccessible(page);
});

test('parametri: la presidenza sceglie chi vede i segnali di rischio di abbandono', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const label = 'Chi vede i segnali di rischio di abbandono';
  const field = page.getByRole('button', { name: new RegExp(`${label}$`) });
  await expect(field).toContainText('I docenti della classe');
  const form = page.locator('form').filter({ has: field });
  for (const [value, text] of [
    ['coordinator', 'Solo il coordinatore'],
    ['class_teachers', 'I docenti della classe'],
  ] as const) {
    await pick(form, label, value);
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Soglie di assenze e rischio salvate' }).last(),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: new RegExp(`${label}$`) })).toContainText(text);
  }
  await expectAccessible(page);
});

test('parametri: la presidenza sceglie quanti giorni prima arriva il promemoria dei colloqui', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const days = page.getByLabel('Giorni prima del colloquio');
  await expect(days).toHaveValue('1');
  const form = page.locator('form').filter({ has: days });
  for (const value of ['2', '1']) {
    await days.fill(value);
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Promemoria dei colloqui salvato' }).last(),
    ).toBeVisible();
    await expect(page.getByLabel('Giorni prima del colloquio')).toHaveValue(value);
  }
  await expectAccessible(page);
});

test('parametri: la presidenza sceglie che cosa dice una notifica push sul telefono bloccato', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const block = page.getByRole('region', { name: 'Testo delle notifiche push' });
  for (const value of ['generic', 'kind']) {
    await pick(block, 'La notifica dice', value);
    await expect(
      page.getByRole('status').filter({ hasText: 'Testo delle notifiche push salvato' }).last(),
    ).toBeVisible();
  }
  await expectAccessible(page);
});

test('parametri: la presidenza sceglie quando e a chi arriva il promemoria delle scadenze dei piani', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const days = page.getByLabel('Giorni prima della scadenza');
  const form = page.locator('form').filter({ has: days });
  const saved = page
    .getByRole('status')
    .filter({ hasText: 'Promemoria delle scadenze salvato' })
    .last();
  for (const value of ['10', '14']) {
    await days.fill(value);
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(saved).toBeVisible();
    await expect(page.getByLabel('Giorni prima della scadenza')).toHaveValue(value);
  }
  await form.getByRole('button', { name: /Manda ora i promemoria/ }).click();
  await expect(form.getByRole('status')).toBeVisible();
  await expectAccessible(page);
});

test('parametri: la presidenza sceglie gli accompagnatori in più per gli studenti con disabilità', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  // The extra companions for students with a disability: the school's choice, saved and kept.
  const ratio = page.getByLabel(/Studenti con disabilità per accompagnatore in più/);
  const saveRatio = async (value: string) => {
    await ratio.fill(value);
    await page
      .locator('form')
      .filter({ has: ratio })
      .getByRole('button', { name: 'Salva' })
      .click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Regole delle uscite salvate' }).last(),
    ).toBeVisible();
  };
  await expect(ratio).toHaveValue('1');
  await saveRatio('2');
  await page.reload();
  await expect(ratio).toHaveValue('2');
  await saveRatio('1');
});

test('parametri: la presidenza cambia il modello del verbale dello scrutinio', async ({ page }) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  await expect(page.getByRole('heading', { name: 'Verbale dello scrutinio' })).toBeVisible();
  const restore = page.getByRole('button', { name: 'Torna al modello del registro' });
  await expect(restore).toBeDisabled();
  await page.getByLabel('Esito non ancora deliberato').fill('in attesa di delibera');
  await page.getByRole('button', { name: 'Salva il modello' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Modello del verbale salvato' }),
  ).toBeVisible();
  await expect(restore).toBeEnabled();
  await expectAccessible(page);
  await restore.click();
  await page.getByRole('button', { name: 'Salva il modello' }).click();
  await expect(restore).toBeDisabled();
});

test('parametri: la presidenza sceglie cosa fa il ricalcolo delle proposte dello scrutinio', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  await expect(page.getByRole('heading', { name: 'Scrutini', exact: true })).toBeVisible();
  const label = 'Quando chi presiede ricalcola le proposte, quelle scritte dal docente';
  const block = page.locator('form').filter({ hasText: label });
  const save = async () => {
    await block.getByRole('button', { name: 'Salva' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Criteri degli scrutini salvati' }).last(),
    ).toBeVisible();
  };
  await pick(block, label, 'replace');
  await save();
  await page.reload();
  await expect(block.locator('select[name=recompute]')).toHaveValue('replace');
  await expectAccessible(page);
  await pick(block, label, 'keep');
  await save();
});

test('parametri: la presidenza sceglie la scala dei giudizi di religione', async ({ page }) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  await expect(
    page.getByRole('heading', { name: 'Giudizi di religione e attività alternativa' }),
  ).toBeVisible();
  const restore = page.getByRole('button', { name: 'Torna alla scala del registro' });
  await expect(restore).toBeDisabled();
  await page.getByLabel('Giudizio 1', { exact: true }).fill('non sufficiente');
  await page.getByRole('button', { name: 'Salva la scala' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Scala dei giudizi salvata' }),
  ).toBeVisible();
  await expect(restore).toBeEnabled();
  await expectAccessible(page);
  await restore.click();
  await page.getByRole('button', { name: 'Salva la scala' }).click();
  await expect(restore).toBeDisabled();
});

test('parametri: la presidenza sceglie come il tabellone mostra il giudizio sospeso', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const block = page.getByRole('region', { name: 'Tabellone alle famiglie' });
  await expect(block).toBeVisible();
  const save = async (suspension: string, days: string) => {
    await pick(block, 'Come compare il giudizio sospeso prima di settembre', suspension);
    await block.getByLabel('Giorni di pubblicazione (vuoto = senza limite)').fill(days);
    await block.getByRole('button', { name: 'Salva' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Scelte sul tabellone salvate' }),
    ).toBeVisible();
  };
  await save('pending', '15');
  await expectAccessible(page);
  await save('shown', '');
});

test('libri di testo: la presidenza sceglie cosa pubblicare, la pagina pubblica li mostra', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const block = page.getByRole('region', { name: 'Libri di testo sul sito' });
  await expect(block).toBeVisible();
  await pick(block, 'Separatore del file delle adozioni', 'tab');
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Scelte sui libri di testo salvate' }),
  ).toBeVisible();
  await expectAccessible(page);
  await pick(block, 'Separatore del file delle adozioni', 'semicolon');
  await block.getByRole('button', { name: 'Salva' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Scelte sui libri di testo salvate' }),
  ).toBeVisible();

  await signOut(page);
  await page.goto(`/scuole/${ministryCode()}/libri`);
  await expect(page.getByRole('heading', { name: 'Libri di testo', level: 1 })).toBeVisible();
  await expectAccessible(page);
});

test('recupero: la segreteria crea uno sportello, il docente registra un incontro, la famiglia lo vede', async ({
  page,
  context,
}) => {
  const school = demo();
  await signInWithPassword(page, school.secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  await page.goto('/recupero');
  await expect(page.getByText('Nessun corso.')).toBeVisible();
  await page.getByRole('button', { name: 'Nuovo corso' }).click();
  const dialog = page.getByRole('dialog');
  await pick(dialog, 'Tipo', 'help_desk');
  const maths = await dialog
    .locator('select[name=subjectId] option', { hasText: 'Matematica' })
    .getAttribute('value');
  await pick(dialog, 'Materia (per recupero e sportello)', maths ?? '');
  await dialog.getByLabel('Titolo').fill('Sportello di Matematica');
  const galli = await dialog
    .locator('select[name=teacherId] option', { hasText: 'Galli' })
    .first()
    .getAttribute('value');
  await pick(dialog, 'Docente', galli ?? '');
  await fillDate(dialog, 'Al', '2027-05-31');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Crea il corso' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Corso creato' })).toBeVisible();
  await page.getByRole('button', { name: 'Iscrivi', exact: true }).click();
  const enroll = page.getByRole('dialog');
  const giulia = await enroll
    .locator('select[name=studentId] option', { hasText: 'Verdi Giulia' })
    .getAttribute('value');
  await pick(enroll, 'Studente', giulia ?? '');
  await enroll.getByRole('button', { name: 'Iscrivi' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Studente iscritto' })).toBeVisible();
  await signOut(page);

  await signInWithPassword(page, school.teacherEmail.replace('docente+', 'galli+'));
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/recupero');
  await page.getByRole('button', { name: 'Sportello di Matematica' }).click();
  await page.getByRole('button', { name: 'Registra un incontro' }).click();
  await page.getByLabel('Argomento').fill('Equazioni di secondo grado');
  await page.getByRole('dialog').getByRole('button', { name: 'Registra' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Incontro registrato' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Verdi Giulia/ }).getByText('1/1')).toBeVisible();
  await expectAccessible(page);
  await signOut(page);

  await signInWithSpid(context, school.guardianCookie);
  await page.goto('/');
  await expect(page).toHaveURL(/\/famiglia\/stu_/);
  await page.getByRole('link', { name: 'Corsi e sportelli' }).first().click();
  await expect(page.getByText('Sportello di Matematica')).toBeVisible();
  await expect(page.getByText(/Presente a 1 incontri su 1/)).toBeVisible();
  await expectAccessible(page);
});

test('famiglia: il genitore delega il ritiro e sceglie le notifiche', async ({ page, context }) => {
  await signInWithSpid(context, demo().guardianCookie);
  await page.goto('/');
  await expect(page).toHaveURL(/\/famiglia\/stu_/);
  await page.getByRole('link', { name: 'Deleghe al ritiro' }).first().click();
  await expect(page.getByRole('heading', { name: 'Deleghe al ritiro', level: 1 })).toBeVisible();
  await page.getByLabel('Nome e cognome').fill('Carla Bianchi');
  await page.getByLabel(/^Documento di riconoscimento/).fill('Carta d’identità CA11111BB');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Delega', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Delega registrata' })).toBeVisible();
  await expect(page.getByText('Carla Bianchi')).toBeVisible();

  await page.goto('/notifiche');
  await pick(page, 'Un voto nuovo, Email', 'immediate');
  await expect(page.getByRole('status').filter({ hasText: 'Preferenza salvata' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Un voto nuovo, Email$/ })).toContainText('Subito');
  await expectAccessible(page);
});

test('statistiche, prenotazioni, libri e competenze', async ({ page }) => {
  const school = demo();
  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/statistiche');
  await expect(page.getByRole('heading', { name: 'Assenze rispetto al limite' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ore non firmate' })).toBeVisible();
  await expectAccessible(page);

  await page.goto('/prenotazioni');
  await page.getByRole('button', { name: 'Nuova risorsa' }).click();
  const res = page.getByRole('dialog');
  await pick(res, 'Tipo', 'lab');
  await res.getByLabel('Nome').fill('Laboratorio di chimica');
  await res.getByRole('button', { name: 'Aggiungi' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Risorsa aggiunta' })).toBeVisible();
  // The school's rules for bookings: the presidenza changes them (RES-1).
  await expect(page.getByRole('heading', { name: 'Regole delle prenotazioni' })).toBeVisible();
  await page.getByLabel('Settimane al massimo di una prenotazione settimanale').fill('30');
  await page.getByRole('button', { name: 'Salva le regole' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Regole delle prenotazioni salvate' }),
  ).toBeVisible();

  await page.goto('/competenze');
  await page.getByRole('button', { name: 'Crea il modello ministeriale' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Modello creato' })).toBeVisible();
  await expect(page.getByText('Nessuna classe da certificare.')).toBeVisible();
  await expectAccessible(page);
  await signOut(page);

  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto('/prenotazioni');
  await fillDate(page, 'Giorno', nextSchoolDay());
  await page.getByLabel('Per che cosa').fill('Esperienza sulle soluzioni');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Prenota', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Prenotato' })).toBeVisible();
  await expect(page.getByText('Esperienza sulle soluzioni')).toBeVisible();
  // Every week for three weeks from the week after, all or nothing.
  const inWeeks = (weeks: number) =>
    new Date(Date.parse(nextSchoolDay()) + weeks * 7 * 86_400_000).toISOString().slice(0, 10);
  await fillDate(page, 'Giorno', inWeeks(1));
  await page.getByText('Ogni settimana, stesso giorno e stessa ora').click();
  await fillDate(page, 'Fino al', inWeeks(3));
  await page.getByLabel('Per che cosa').fill('Laboratorio settimanale');
  await page.getByRole('button', { name: 'Prenota', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Prenotato' }).last()).toBeVisible();

  await page.goto('/libri');
  await page.getByRole('button', { name: 'Proponi un libro' }).click();
  const book = page.getByRole('dialog');
  await book.getByLabel('Sezione').fill('B');
  await pick(book, 'Anno di corso', '4');
  await book.getByLabel('ISBN').fill('978-88-08-18239-5');
  const art = await book
    .locator('select[name=subjectId] option', { hasText: 'Storia dell' })
    .getAttribute('value');
  await pick(book, 'Materia', art ?? '');
  await book.getByLabel('Titolo').fill('Itinerario nell’arte');
  await book.getByLabel('Autori').fill('Cricco, Di Teodoro');
  await book.getByLabel('Editore', { exact: true }).fill('Zanichelli');
  await book.getByLabel('Prezzo in euro').fill('32,50');
  await expectAccessible(page);
  await book.getByRole('button', { name: 'Proponi' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Libro proposto' })).toBeVisible();
  await signOut(page);

  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/libri');
  await page.getByRole('button', { name: 'Decidi: Itinerario nell’arte' }).click();
  await page.getByLabel(/^Oppure il riferimento/).fill('Delibera n. 12 del 15/05/2027');
  await page.getByRole('button', { name: 'Registra' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Decisione registrata' })).toBeVisible();
  await expect(page.getByText('Adottato', { exact: true })).toBeVisible();
  await expectAccessible(page);
});

test('generatore dell’orario: la presidenza imposta la settimana e le ore di una cattedra', async ({
  page,
}) => {
  const school = demo();
  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/orario/generatore');
  await expect(page.getByText('Imposta la settimana della scuola')).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel('Ore del mattino').fill('6');
  await page.getByLabel('Ore del pomeriggio').fill('0');
  await page.getByRole('button', { name: 'Salva la settimana' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Settimana salvata' })).toBeVisible();
  await expect(page.getByText(/mancano le ore settimanali/).first()).toBeVisible();
  await page
    .getByRole('row')
    .filter({ hasText: 'Da indicare' })
    .first()
    .getByRole('button', { name: 'Modifica' })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Ore a settimana').fill('4');
  await pick(dialog, 'Ore di fila', '2');
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Ore salvate' })).toBeVisible();
  await expect(page.getByText('blocchi da 2').first()).toBeVisible();
  await expectAccessible(page);
});

test('lezioni contemporanee: la presidenza mette due cattedre alla stessa ora, poi archivia', async ({
  page,
}) => {
  const school = demo();
  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/orario/generatore');
  await expect(page.getByText('Nessun gruppo di lezioni contemporanee.')).toBeVisible();
  await page.getByRole('button', { name: 'Nuovo gruppo' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nome del gruppo').fill('Religione e alternativa');
  const boxes = dialog.getByRole('checkbox');
  await boxes.nth(0).check({ force: true });
  await boxes.nth(1).check({ force: true });
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Salva' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Gruppo salvato' })).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'Religione e alternativa' });
  await expect(row).toBeVisible();
  await expectAccessible(page);
  await row.getByRole('button', { name: 'Archivia' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Gruppo archiviato' })).toBeVisible();
  await expect(page.getByText('Nessun gruppo di lezioni contemporanee.')).toBeVisible();
});

test('bozza dell’orario: la presidenza scambia due ore di una classe e ne blocca una', async ({
  page,
}) => {
  const school = demo();
  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  // The data of the generator through the API, as the presidenza would complete them: a week of
  // 6 morning hours and one hour a week for every post, so the art and Italian hours of Prof.
  // Rossi in 4ª B can always be swapped (same teacher, one hour of each subject a day at most).
  const api = async <T>(method: 'GET' | 'POST', path: string, data?: unknown): Promise<T> => {
    const response = await page.request.fetch(`${API_URL}${path}`, {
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
  });
  const planning = await api<{ posts: { teachingId: string }[] }>(
    'GET',
    `/timetable-generator?schoolYearId=${year.id}`,
  );
  for (const post of planning.posts)
    await api('POST', `/timetable-generator/loads/${post.teachingId}`, { weeklyHours: 1 });
  await api('POST', '/timetable-generator/drafts', {
    schoolYearId: year.id,
    seed: 7,
    iterations: 20_000,
  });
  // No worker runs beside the tests: one round of it, for this school only.
  execFileSync('pnpm', ['--filter', '@registro/api', 'drafts:once', school.schoolId], {
    cwd: join(__dirname, '..', '..', '..'),
    encoding: 'utf8',
  });

  await page.goto('/segreteria/orario/generatore');
  await page.getByRole('button', { name: 'Apri', exact: true }).first().click();
  // The first class in order is 4ª B, the class of the demo school.
  await expect(
    page.getByRole('table', { name: `Bozza dell’orario: ${school.className}` }),
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: /^Sposta .*, Storia dell’arte$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Sposti' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: /^Scambia con .*, Italiano$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Ore scambiate' })).toBeVisible();
  await expect(page.getByText(/^Ritoccata a mano, l’ultima volta/)).toBeVisible();
  await page.getByRole('button', { name: /^Blocca .*, Italiano$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Ora bloccata' })).toBeVisible();
  await expect(page.getByText('Bloccata', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rigenera tenendo l’ora bloccata' })).toBeVisible();
  await expectAccessible(page);
});

test('parametri: la presidenza sceglie da quando la prova di una verifica si mostra alla classe', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const block = page
    .locator('form')
    .filter({ hasText: 'Il docente può mostrare la prova alla classe' });
  for (const value of ['assessment_day', 'day_after']) {
    await pick(block, 'Il docente può mostrare la prova alla classe', value);
    await block.getByRole('button', { name: 'Salva' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Regole delle prove salvate' }).last(),
    ).toBeVisible();
  }
  await expectAccessible(page);
});

test('protocollo: invia al conservatore il registro giornaliero di un giorno passato', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/protocollo');
  await expect(page.getByRole('heading', { name: 'Conservazione' })).toBeVisible();
  // The title shows while the block loads: wait for its content.
  await expect(page.getByRole('heading', { name: 'Da inviare' })).toBeVisible();
  const send = page.getByRole('button', { name: /^Invia il registro del/ }).first();
  // Every past day of the month may already be sent by an earlier run.
  if (await send.isVisible()) {
    await send.click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Registro inviato al conservatore' }).last(),
    ).toBeVisible();
  }
  await expect(page.getByRole('cell', { name: /^FAKE-/ }).first()).toBeVisible();
  await expectAccessible(page);
});

test('parametri: la presidenza sceglie come si conserva il registro di protocollo', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const days = page.getByLabel('Entro quanti giorni lavorativi');
  await expect(days).toHaveValue('1');
  const form = page.locator('form').filter({ has: days });
  for (const value of ['2', '1']) {
    await days.fill(value);
    await form.getByRole('button', { name: 'Salva' }).click();
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: 'Conservazione del registro di protocollo salvata' })
        .last(),
    ).toBeVisible();
    await expect(page.getByLabel('Entro quanti giorni lavorativi')).toHaveValue(value);
  }
  await expectAccessible(page);
});

test('parametri: la presidenza sceglie come si rimborsano i pagamenti', async ({ page }) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/parametri');
  const block = page.getByRole('region', { name: 'Rimborsi dei pagamenti' });
  await expect(block).toBeVisible();
  const reference = block.getByRole('checkbox', { name: /riferimento del bonifico/ });
  const save = async () => {
    await block.getByRole('button', { name: 'Salva' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Scelte sui rimborsi salvate' }).last(),
    ).toBeVisible();
  };
  await reference.check({ force: true });
  await save();
  await expect(reference).toBeChecked();
  await expectAccessible(page);
  await reference.uncheck({ force: true });
  await save();
});
