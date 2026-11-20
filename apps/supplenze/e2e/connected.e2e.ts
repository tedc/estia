import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/**
 * TOOL-2: «Supplenze» outside the register, connected with the access of the presidenza (OAuth 2
 * code + PKCE, PRV-2): it reads the register's cover dashboard of the day («Dal registro») with
 * the school's criteria, shows it with the same rows and sheets, and sends the person to the
 * register to name the substitute. Needs the local database of development
 * (playwright.connected.config.ts).
 */
interface DemoTool {
  principalEmail: string;
  password: string;
  clientId: string;
}

const demo = (): DemoTool =>
  JSON.parse(readFileSync(join(__dirname, '.demo-tool.json'), 'utf8')) as DemoTool;
const WEB = process.env.E2E_WEB_URL ?? 'http://localhost:3200';
const TOOL = `http://localhost:${process.env.E2E_TOOL_PORT ?? 3222}`;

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

test('reads the dashboard of the register with the access of the presidenza', async ({ page }) => {
  await page.goto(`${WEB}/accedi`);
  await page.getByLabel('Email').fill(demo().principalEmail);
  await page.getByLabel('Password').fill(demo().password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/accedi'));

  await page.goto(`${TOOL}/`);
  await page.getByRole('button', { name: 'Collega il registro' }).click();
  await page.waitForURL(`${WEB}/collega?**`);
  expect(new URL(page.url()).searchParams.get('scope')).toBe(
    'substitutions.read substitution_proposals.write',
  );
  await page.getByRole('button', { name: 'Consenti', exact: true }).click();
  await page.waitForURL(`${TOOL}/`);
  await expect(page.getByText('Collegato come')).toBeVisible();

  // «Dal registro»: the register's dashboard, read only; the nomination is in the register.
  await page.getByRole('button', { name: 'Dal registro' }).click();
  await expect(
    page.getByText('Il cruscotto del registro, con i criteri della scuola.'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: /Ore da coprire/ })).toBeVisible();
  const nominate = page.getByRole('link', { name: 'Nomina nel registro' });
  await expect(nominate).toHaveAttribute(
    'href',
    new RegExp(`^${WEB}/segreteria/supplenze\\?data=`),
  );
  // Nothing is assigned from the tool when it reads the register.
  await expect(page.locator('button.pick')).toHaveCount(0);
  await expectAccessible(page);

  // Back to the files: the tool still works alone.
  await page.getByRole('button', { name: 'Da file' }).click();
  await expect(page.getByRole('heading', { name: 'Comincia' })).toBeVisible();
});
