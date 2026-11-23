import { expect, type Page, test } from '@playwright/test';
import { expectAccessible } from './a11y';

/**
 * Every page of «Lezioni» at 320 px (the text zoomed to 400%, WCAG 1.4.10) and in the dark scheme of the
 * system: nothing scrolls sideways, and axe passes. The sheets of «Stampa» stay white in the dark too,
 * so what is on them is measured on white; the theme switch of the preview shows the chosen theme.
 */

const PAGES = [
  '/',
  '/regia/?c=e2e-stretta',
  '/scrivi/',
  '/stampa/',
  '/stampa/?v=scaletta',
  '/stampa/?v=foglio',
  '/aiuto/',
];

async function noSideways(page: Page) {
  const extra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(extra).toBe(0);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`at 320 px, ${colorScheme}: nothing scrolls sideways, axe passes`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 320, height: 640 },
      colorScheme,
    });
    const page = await context.newPage();
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.locator('h1').first()).toBeAttached();
      await noSideways(page);
      await expectAccessible(page);
    }
    await context.close();
  });
}

test('the theme chosen in the preview is shown, not only by its colour', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'dark' });
  const page = await context.newPage();
  await page.goto('/');
  const chosen = page.getByRole('button', { name: 'Lavagna' });
  await expect(chosen).toHaveAttribute('aria-pressed', 'true');
  const other = page.getByRole('button', { name: 'Chiara' });
  const look = (b: typeof chosen) =>
    b.evaluate((el) => [getComputedStyle(el).boxShadow, getComputedStyle(el).backgroundColor]);
  expect(await look(chosen)).not.toEqual(await look(other));
  await expectAccessible(page);
  await context.close();
});
