import { expect, type Page, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// The accessibility statement and the reports of barriers (A11Y-16, Legge 4/2004): the same
// three links in the same place on the sign-in, in the frame and on every public page; the
// presidenza sets the statement; anyone reports, the presidenza answers.

const ministryCode = () => `DEV${demo().schoolId.slice(-7)}`;
const LINKS = [
  'Dichiarazione di accessibilità',
  'Segnala un problema di accessibilità',
  'Procedura presso AgID',
];

async function expectLinks(page: Page) {
  const nav = page.getByRole('navigation', { name: 'Accessibilità' });
  await expect(nav).toBeVisible();
  await expect(nav.getByRole('link')).toHaveText(LINKS);
  return nav;
}

test('i collegamenti di accessibilità sono su accesso, registro e pagine pubbliche (A11Y-16)', async ({
  page,
}) => {
  await page.goto('/accedi');
  const signIn = await expectLinks(page);
  await expect(page.getByRole('contentinfo')).toContainText('Dichiarazione di accessibilità');
  await signIn.getByRole('link', { name: 'Dichiarazione di accessibilità' }).click();
  await expect(page).toHaveURL(/\/accessibilita$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Accessibilità' })).toBeVisible();
  await expectAccessible(page);
  // The links and the page read as well in the dark theme, and at 320 px (zoom at 400%).
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectAccessible(page);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/accedi');
  await expectLinks(page);
  await expectAccessible(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await page.emulateMedia({ colorScheme: 'light' });
  await page.setViewportSize({ width: 1360, height: 900 });

  await page.goto(`/scuole/${ministryCode()}/albo`);
  await expect(page.getByRole('heading', { level: 1, name: 'Albo online' })).toBeVisible();
  await expectLinks(page);
  await expectAccessible(page);

  await signInWithPassword(page, demo().teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  const frame = await expectLinks(page);
  await expect(
    frame.getByRole('link', { name: 'Segnala un problema di accessibilità' }),
  ).toHaveAttribute(
    'href',
    new RegExp(`/scuole/${ministryCode()}/accessibilita\\?pagina=%2Foggi#segnala$`),
  );
});

test('la presidenza collega la dichiarazione e risponde a una segnalazione (A11Y-16)', async ({
  page,
}) => {
  await signInWithPassword(page, demo().principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.goto('/segreteria/accessibilita');
  await expect(page.getByRole('heading', { level: 1, name: 'Accessibilità' })).toBeVisible();
  const statement = page.getByLabel('Indirizzo della dichiarazione su form.agid.gov.it');
  await statement.fill('https://form.agid.gov.it/view/esempio-e2e');
  await page.getByLabel('Email per le segnalazioni').fill('accessibilita@scuola.example.it');
  await page.getByRole('button', { name: 'Salva' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Dati di accessibilità salvati' }),
  ).toBeVisible();
  await expect(statement).toHaveValue('https://form.agid.gov.it/view/esempio-e2e');
  await expectAccessible(page);

  // Anyone, signed in or not, reports from the public page of the school.
  const context = await page.context().browser()?.newContext();
  const visitor = await context?.newPage();
  if (!visitor) throw new Error('no browser');
  await visitor.goto(`/scuole/${ministryCode()}/accessibilita?pagina=%2Fscuole%2Falbo#segnala`);
  await expect(
    visitor.getByRole('link', { name: 'leggi la dichiarazione di accessibilità' }),
  ).toHaveAttribute('href', 'https://form.agid.gov.it/view/esempio-e2e');
  await expect(visitor.getByLabel('Pagina in cui è successo (facoltativo)')).toHaveValue(
    '/scuole/albo',
  );
  await visitor
    .getByLabel('Che cosa non hai potuto fare')
    .fill('Con il lettore di schermo non sento il titolo dei documenti dell’albo.');
  await visitor.getByRole('button', { name: 'Invia la segnalazione' }).click();
  await expect(
    visitor.getByRole('status').filter({ hasText: 'Segnalazione inviata' }),
  ).toBeVisible();
  await expectAccessible(visitor);
  await context?.close();

  await page.reload();
  await expect(page.getByText('Con il lettore di schermo non sento il titolo')).toBeVisible();
  await expect(page.getByText('30 giorni per rispondere').first()).toBeVisible();
  await page
    .getByRole('button', { name: /^Rispondi alla segnalazione/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Risposta').fill('Grazie: abbiamo segnalato il difetto, sarà corretto.');
  await dialog.getByRole('button', { name: 'Registra la risposta' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Risposta registrata' })).toBeVisible();
  await expect(page.getByText('Risposta data').first()).toBeVisible();
  await expectAccessible(page);

  // A report that came by email is recorded here, its 30 days counted (the hybrid rule).
  await page
    .getByRole('button', {
      name: 'Registra una segnalazione arrivata per email, lettera o telefono',
    })
    .click();
  const record = page.getByRole('dialog', { name: 'Registra una segnalazione' });
  await record
    .getByLabel('Che cosa non ha potuto fare')
    .fill('Per email: la pagella in PDF non si legge con la sintesi vocale.');
  await expectAccessible(page);
  await record.getByRole('button', { name: 'Registra la segnalazione' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Segnalazione registrata' }),
  ).toBeVisible();
  const row = page.getByRole('listitem').filter({ hasText: 'la pagella in PDF' });
  await expect(row).toContainText('Ricevuta per email');
  await expect(row.getByRole('button', { name: /^Rispondi/ })).toBeVisible();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectAccessible(page);
});
