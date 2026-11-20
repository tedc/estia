import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * TOOL-0: «Orario», a site of its own, connects to a register of development with the access of
 * the office (OAuth 2 code + PKCE; the timetable scopes are the office's since TOOL-1), says who it works for, comes back to the page it left, and
 * disconnects: the register closes the access at once.
 */
interface DemoTool {
  secretaryEmail: string;
  password: string;
  clientId: string;
}

const demo = (): DemoTool =>
  JSON.parse(readFileSync(join(__dirname, '.demo-tool.json'), 'utf8')) as DemoTool;
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:3200';
const TOOL = `http://localhost:${process.env.E2E_TOOL_PORT ?? 3212}`;

async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('nextjs-portal')
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(serious.map((v) => v.id)).toEqual([]);
}

test('connects to the register, comes back, and disconnects', async ({ page }) => {
  // The office is signed in to the register, as every morning.
  await page.goto(`${WEB}/accedi`);
  await page.getByLabel('Email').fill(demo().secretaryEmail);
  await page.getByLabel('Password').fill(demo().password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/accedi'));

  // The tool works alone first.
  await page.goto(`${TOOL}/`);
  await page.getByLabel('Titolo del lavoro').fill('Orario 2026/27');
  await expect(page.getByText('Modifiche non salvate su file')).toBeVisible();
  await expectAccessible(page);

  // «Collega il registro»: the consent page of the register shows what the tool asks.
  await page.getByRole('button', { name: 'Collega il registro' }).click();
  await page.waitForURL(`${WEB}/collega?**`);
  await expect(page.getByText('Orario', { exact: false }).first()).toBeVisible();
  const consent = new URL(page.url());
  expect(consent.searchParams.get('client_id')).toBe(demo().clientId);
  expect(consent.searchParams.get('code_challenge_method')).toBe('S256');
  expect(consent.searchParams.get('scope')).toBe('timetable.read timetable_proposals.write');
  await page.getByRole('button', { name: 'Consenti', exact: true }).click();

  // Back to the page it left, connected, the work still there, no code left in the address.
  await page.waitForURL(`${TOOL}/`);
  await expect(page.getByText('Collegato come')).toBeVisible();
  await expect(page.getByLabel('Titolo del lavoro')).toHaveValue('Orario 2026/27');
  expect(page.url()).not.toContain('code=');
  const key = `registro.connect.token.${demo().clientId}`;
  const token = await page.evaluate((k) => sessionStorage.getItem(k), key);
  expect(token).toBeTruthy();
  // Only in this tab: never in the browser's lasting storage.
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('accessToken');

  // TOOL-1: the data of the register's year come in, with the register's checks.
  await page
    .getByRole('navigation', { name: 'Parti del lavoro' })
    .getByRole('button', { name: 'Registro' })
    .click();
  await page.getByRole('button', { name: 'Leggi i dati del registro' }).click();
  await expect(page.getByText(/\d+ cattedre, \d+ docenti/)).toBeVisible();
  await expectAccessible(page);

  // «Scollega»: the register closes the access, the tab forgets it.
  await page.getByRole('button', { name: 'Scollega' }).click();
  await expect(page.getByText('il registro ha chiuso l’accesso')).toBeVisible();
  expect(await page.evaluate((k) => sessionStorage.getItem(k), key)).toBeNull();
  const { accessToken } = JSON.parse(token ?? '{}') as { accessToken: string };
  const after = await page.request.get(
    `${process.env.E2E_API_URL ?? 'http://localhost:3201'}/client/me`,
    { headers: { authorization: `Bearer ${accessToken}` } },
  );
  expect(after.status()).toBe(401);
});

test('a refused consent leaves the tool working alone', async ({ page }) => {
  await page.goto(`${WEB}/accedi`);
  await page.getByLabel('Email').fill(demo().secretaryEmail);
  await page.getByLabel('Password').fill(demo().password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/accedi'));
  await page.goto(`${TOOL}/`);
  await page.getByRole('button', { name: 'Collega il registro' }).click();
  await page.waitForURL(`${WEB}/collega?**`);
  await page.getByRole('button', { name: 'Non consentire' }).click();
  await expect(page.getByText('Collegamento rifiutato nel registro')).toBeVisible();
  await page.getByRole('link', { name: 'Torna allo strumento' }).click();
  await expect(page.getByRole('button', { name: 'Collega il registro' })).toBeVisible();
});
