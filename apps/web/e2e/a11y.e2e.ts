import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// Every screen, light and dark, against the WCAG 2.1 AA rules axe can check automatically.
test('le schermate del docente sono accessibili', async ({ page }) => {
  const school = demo();
  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  const pages = [
    '/agenda',
    '/colloqui',
    '/orario',
    '/scrutini',
    '/comunicazioni',
    '/comunicazioni/nuova',
    ...['voti', 'agenda', 'note', 'ore', 'studenti', 'orario', 'scrutinio'].map(
      (tab) => `/classi/${school.classId}/${tab}`,
    ),
  ];
  for (const path of pages) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /^Carico|Apro/ })).toHaveCount(0);
    await expectAccessible(page);
  }
  await page.goto(`/classi/${school.classId}/studenti`);
  await page.getByRole('link', { name: 'Verdi Giulia' }).click();
  await expect(page.getByRole('heading', { name: 'Giulia Verdi', level: 1 })).toBeVisible();
  await expectAccessible(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectAccessible(page);
});

test('le schermate della segreteria sono accessibili', async ({ page }) => {
  await signInWithPassword(page, demo().secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  for (const path of ['', '/studenti', '/persone', '/classi', '/orario', '/anno', '/moduli']) {
    await page.goto(`/segreteria${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: /^Carico|Apro|Preparo/ })).toHaveCount(
      0,
    );
    await expectAccessible(page);
  }
});
