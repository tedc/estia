import { expect, type Page, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword, signInWithSpid } from './fixtures';

/** At 390 px nothing may scroll sideways but the tables meant to. */
async function expectNoSideScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test('lo studente vede la sua giornata sul telefono', async ({ page, context }) => {
  await signInWithSpid(context, demo().studentCookie);
  await page.goto('/');
  await expect(page).toHaveURL(/\/famiglia\/stu_/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Ciao Luca');
  await expect(page.getByRole('navigation', { name: 'Sezioni' })).toBeVisible();
  await expectNoSideScroll(page);
  // The tab bar below never covers the focus (A11Y-1).
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingBottom),
  ).toBe('64px');
  await page
    .getByRole('navigation', { name: 'Sezioni' })
    .getByRole('link', { name: 'Agenda' })
    .click();
  await expect(page.getByRole('heading', { name: 'Agenda' })).toBeVisible();
  await expectNoSideScroll(page);
  await expectAccessible(page);
});

test('il registro di classe si usa anche sul telefono', async ({ page }) => {
  await signInWithPassword(page, demo().teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await expectNoSideScroll(page);
  await page.getByRole('button', { name: 'Apri il menu' }).click();
  await page.getByRole('link', { name: demo().className, exact: true }).click();
  await expect(page.getByRole('heading', { name: demo().className, level: 1 })).toBeVisible();
  await expectNoSideScroll(page);
});

test('la collaboratrice scolastica vede le supplenze di oggi sul telefono (SUB-9)', async ({
  page,
}) => {
  await signInWithPassword(page, demo().assistantEmail);
  await expect(page).toHaveURL(/\/personale$/);
  await page.getByRole('button', { name: 'Apri il menu' }).click();
  await page.getByRole('link', { name: 'Supplenze di oggi' }).click();
  await expect(page.getByRole('heading', { name: 'Supplenze di oggi', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Adesso' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Entrate e uscite delle classi' })).toBeVisible();
  // Only who covers what: never who is absent, nor why.
  await expect(page.getByText(/Assente/)).toHaveCount(0);
  // Read only: nothing to assign from here.
  await expect(page.getByRole('button', { name: /Copri|Assegna/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Stampa il foglio' })).toBeVisible();
  await expectNoSideScroll(page);
  await expectAccessible(page);
});

test('senza codice la pagina della portineria spiega cosa fare (SUB-9)', async ({ page }) => {
  await page.goto('/scuole/ABCD12345/supplenze');
  await expect(page.getByRole('alert').filter({ hasText: 'Manca il codice' })).toBeVisible();
  await expectNoSideScroll(page);
  await expectAccessible(page);
});

/** Where the focus is: inside the menu, the content or elsewhere. */
async function focusPlace(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return 'body';
    if (el.closest('#menu')) return 'menu';
    if (el.closest('#contenuto')) return 'content';
    return 'other';
  });
}

test('il menu del telefono: chiuso è fuori dal Tab, aperto tiene il focus, Esc lo chiude (A11Y-1)', async ({
  page,
}) => {
  await signInWithPassword(page, demo().teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  // The page's own heading, not the one of the frame while it loads.
  await expect(page.locator('main h1:not([data-fallback])')).toBeVisible();
  // The day's content in full (its hours depend on the weekday and the time: not named here).
  await expect(page.getByRole('region', { name: 'Da sistemare' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /^Carico/ })).toHaveCount(0);
  // The bar on top is a landmark; the fixed bars never cover the focus.
  await expect(
    page.getByRole('banner').getByRole('button', { name: 'Apri il menu' }),
  ).toBeVisible();
  const padding = await page.evaluate(
    () => getComputedStyle(document.documentElement).scrollPaddingTop,
  );
  expect(padding).toBe('64px');
  // No bar below for the staff: no padding there (it would push the last controls out of reach).
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).scrollPaddingBottom),
  ).toBe('auto');

  // From the top of the page: the skip link, the two buttons of the bar, then the content.
  await page.getByRole('link', { name: 'Vai al contenuto' }).focus();
  const places: string[] = [];
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    places.push(await focusPlace(page));
  }
  expect(places).not.toContain('menu');
  expect(places).toContain('content');

  // Opened, the menu takes the focus on its first item and keeps it.
  const open = page.getByRole('button', { name: 'Apri il menu' });
  await open.click();
  const menu = page.getByRole('complementary', { name: 'Menu del registro' });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Oggi' })).toBeFocused();
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    expect(await focusPlace(page)).toBe('menu');
  }
  await page.keyboard.press('Shift+Tab');
  expect(await focusPlace(page)).toBe('menu');
  await expectAccessible(page);

  // Esc closes it and gives the focus back to the button.
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('complementary', { name: 'Menu del registro' })).toHaveCount(0);

  // The scrim closes it too; a page change closes it and the focus goes to the new h1 (A11Y-2).
  await open.click();
  await page
    .getByRole('button', { name: 'Chiudi il menu' })
    .click({ position: { x: 370, y: 400 } });
  await expect(open).toBeFocused();
  await open.click();
  await menu.getByRole('link', { name: 'Agenda', exact: true }).click();
  await expect(page).toHaveURL(/\/agenda$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(open).toHaveAttribute('aria-expanded', 'false');
  await expectAccessible(page);
});
