import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword, signInWithSpid } from './fixtures';

test.describe('genitore', () => {
  test('conferma la presa visione di una comunicazione', async ({ page, context }) => {
    await signInWithSpid(context, demo().guardianCookie);
    await page.goto('/');
    await expect(page).toHaveURL(/\/famiglia\/stu_/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Giulia');
    await expectAccessible(page);
    await page.emulateMedia({ colorScheme: 'dark' });
    await expectAccessible(page);
    await page.emulateMedia({ colorScheme: 'light' });

    // No scrutiny is closed in the demo school yet: the page says when the pagella comes.
    await page.goto(`${new URL(page.url()).pathname}/pagelle`);
    await expect(page.getByText('Nessuna pagella per ora.')).toBeVisible();
    await expectAccessible(page);

    await page.goto('/comunicazioni');
    await page.getByRole('link', { name: 'Uscita didattica a Firenze' }).click();
    await page.getByRole('button', { name: 'Confermo la presa visione' }).click();
    await expect(page.getByText(/Presa visione il/)).toBeVisible();
    await expectAccessible(page);
  });

  test('prenota un colloquio e il docente lo vede', async ({ page, context, browser }) => {
    await signInWithSpid(context, demo().guardianCookie);
    await page.goto('/');
    await expect(page).toHaveURL(/\/famiglia\/stu_/);
    await page.goto(`${new URL(page.url()).pathname}/colloqui`);
    await expect(page.getByRole('heading', { name: 'Prof. Rossi' })).toBeVisible();
    await page
      .getByRole('button', { name: /, prenota$/ })
      .first()
      .click();
    await expect(
      page.getByRole('status').filter({ hasText: /Prenotato con Prof\. Rossi/ }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Disdici' })).toBeVisible();

    const teacher = await browser.newContext({ baseURL: test.info().project.use.baseURL });
    const teacherPage = await teacher.newPage();
    await signInWithPassword(teacherPage, demo().teacherEmail);
    await expect(teacherPage).toHaveURL(/\/oggi$/);
    await teacherPage.goto('/colloqui');
    await expect(teacherPage.getByText(`${demo().guardianName}, per Giulia Verdi`)).toBeVisible();
    await teacher.close();
  });
});
