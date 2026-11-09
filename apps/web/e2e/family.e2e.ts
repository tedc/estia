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

test.describe('studente', () => {
  test('da minorenne vede quando potrà scegliere che cosa vedono i genitori', async ({
    page,
    context,
  }) => {
    await signInWithSpid(context, demo().studentCookie);
    await page.goto('/');
    await expect(page).toHaveURL(/\/famiglia\/stu_/);
    // Luca is a minor in the demo school: the page is not in the menu, but says when it comes.
    await expect(page.getByRole('link', { name: 'Cosa vedono i genitori' })).toHaveCount(0);
    await page.goto(`${new URL(page.url()).pathname}/genitori`);
    await expect(
      page.getByRole('heading', { name: 'Cosa vedono i tuoi genitori', level: 1 }),
    ).toBeVisible();
    await expect(page.getByText('Potrai scegliere da maggiorenne.')).toBeVisible();
    await expectAccessible(page);
  });

  test('da minorenne apre il suo PFI dal menu, non il PEI né il PDP (PLAN-5)', async ({
    page,
    context,
  }) => {
    await signInWithSpid(context, demo().studentCookie);
    await page.goto('/');
    await expect(page).toHaveURL(/\/famiglia\/stu_/);
    await expect(page.getByRole('link', { name: 'I miei piani' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Il mio PFI' }).click();
    await expect(
      page.getByRole('heading', { name: 'Piani personalizzati', level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /^(PEI|PDP) v\d/ })).toHaveCount(0);
    await expectAccessible(page);
  });
});
