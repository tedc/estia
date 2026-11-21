import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword, signInWithSpid } from './fixtures';

// The frame of every page (A11Y-1, A11Y-2): the menu on a computer, the title of the tab, the h1
// in every state, the focus after a change of page, the 404 and error pages in Italian.

test('sul computer il menu resta nel Tab come prima (A11Y-1)', async ({ page }) => {
  await signInWithPassword(page, demo().teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  const menu = page.getByRole('complementary', { name: 'Menu del registro' });
  await expect(menu).toBeVisible();
  // From the skip link at the top of the page, the next stop is the menu.
  await page.getByRole('link', { name: 'Vai al contenuto' }).focus();
  let inMenu = false;
  for (let i = 0; i < 2 && !inMenu; i++) {
    await page.keyboard.press('Tab');
    inMenu = await page.evaluate(() => document.activeElement?.closest('#menu') !== null);
  }
  expect(inMenu).toBe(true);
  // The phone bar is not shown, so it is no landmark here.
  await expect(page.getByRole('button', { name: 'Apri il menu' })).toBeHidden();
});

test('ogni pagina ha il suo titolo e il focus va al suo h1 (A11Y-2)', async ({ page }) => {
  const school = demo();
  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await expect(page).toHaveTitle('Oggi | Estia');

  const menu = page.getByRole('complementary', { name: 'Menu del registro' });
  await menu.getByRole('link', { name: 'Agenda', exact: true }).click();
  await expect(page).toHaveURL(/\/agenda$/);
  await expect(page).toHaveTitle('Agenda | Estia');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();

  await menu.getByRole('link', { name: school.className, exact: true }).click();
  await expect(page).toHaveTitle(`Giornata · ${school.className} | Estia`);
  await page
    .getByRole('navigation', { name: 'Sezioni del registro' })
    .getByRole('link', { name: 'Voti' })
    .click();
  await expect(page).toHaveURL(/\/voti$/);
  await expect(page).toHaveTitle(`Voti · ${school.className} | Estia`);
  await expect(page.getByRole('heading', { name: school.className, level: 1 })).toBeFocused();
});

test('anche senza permesso la pagina ha il suo h1 e non propone «Riprova» (A11Y-2)', async ({
  page,
  context,
}) => {
  // The student opens a page of the office: the API says no (403).
  await signInWithSpid(context, demo().studentCookie);
  await page.goto('/');
  await expect(page).toHaveURL(/\/famiglia\/stu_/);
  await page.goto('/segreteria/protocollo');
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Riprova' })).toHaveCount(0);
  await expectAccessible(page);
});

test('la pagina che non c’è è in italiano, con la via per tornare (A11Y-2)', async ({ page }) => {
  const response = await page.goto('/pagina-che-non-esiste');
  expect(response?.status()).toBe(404);
  await expect(page.locator('html')).toHaveAttribute('lang', 'it');
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pagina non trovata', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Vai alla pagina iniziale' })).toBeVisible();
  await expect(page).toHaveTitle('Pagina non trovata | Estia');
  await expectAccessible(page);
});
