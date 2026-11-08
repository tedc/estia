import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// UI-2: from a section of the register of one class to the same section of another class,
// without going back to «Le mie classi».
test.describe('cambio di classe nel registro', () => {
  test.beforeEach(async ({ page }) => {
    await signInWithPassword(page, demo().teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
  });

  test('dall’agenda di una classe all’agenda dell’altra, da tastiera', async ({ page }) => {
    const school = demo();
    await page.goto(`/classi/${school.classId}/agenda`);
    await expect(page.getByRole('heading', { name: school.className, level: 1 })).toBeVisible();
    const switcher = page.getByRole('button', { name: /Cambia classe/ });
    await expect(switcher).toBeVisible();
    await expectAccessible(page);

    await switcher.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('option', { name: school.otherClassName })).toBeVisible();
    await expect(page.getByRole('option', { name: school.className })).toBeVisible();
    // axe reads the contrast mid-fade otherwise: wait for the popover to finish opening.
    await expect(page.locator('.f-popover')).not.toHaveAttribute('data-entering');
    await expectAccessible(page);
    // The options are sorted by name and the current class (4ª B) has the focus.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');

    await expect(page).toHaveURL(new RegExp(`/classi/${school.otherClassId}/agenda$`));
    await expect(
      page.getByRole('heading', { name: school.otherClassName, level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Agenda e compiti' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expectAccessible(page);
  });

  test('la giornata resta sulla stessa ora', async ({ page }) => {
    const school = demo();
    await page.goto(`/classi/${school.classId}?ora=3`);
    await expect(page.getByRole('heading', { name: school.className, level: 1 })).toBeVisible();
    await page.getByRole('button', { name: /Cambia classe/ }).click();
    await page.getByRole('option', { name: school.otherClassName }).click();
    await expect(page).toHaveURL(new RegExp(`/classi/${school.otherClassId}\\?ora=3$`));
    await expect(
      page.getByRole('heading', { name: school.otherClassName, level: 1 }),
    ).toBeVisible();
  });

  test('con la palette «5A agenda» si apre l’agenda della 5ª A', async ({ page }) => {
    const school = demo();
    // The cockpit has loaded (session, permissions, commands of the sidebar).
    await expect(page.getByRole('heading', { name: 'Da sistemare' })).toBeVisible();
    await page.keyboard.press('ControlOrMeta+k');
    const input = page.getByRole('combobox', { name: 'Cerca un comando' });
    const short = school.otherClassName.replace(/[^0-9A-Za-z]/g, '');
    await input.fill(`${short} agenda`);
    await expect(
      page.getByRole('option', { name: `Agenda della ${school.otherClassName}` }),
    ).toBeVisible();
    await input.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/classi/${school.otherClassId}/agenda$`));
    await expect(
      page.getByRole('heading', { name: school.otherClassName, level: 1 }),
    ).toBeVisible();
  });
});
