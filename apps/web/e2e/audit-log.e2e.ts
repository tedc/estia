import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// SEC-11: the presidenza consults the register of actions and the sign-in events; the office
// does not see the page in its menu and is told who may consult it.
test('la presidenza consulta il registro delle azioni e gli accessi', async ({ page }) => {
  const school = demo();
  await signInWithPassword(page, school.principalEmail);
  await page.waitForURL(/\/(oggi|segreteria)$/);
  await page.getByRole('link', { name: 'Registro delle azioni' }).click();
  await expect(
    page.getByRole('heading', { name: 'Registro delle azioni', level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole('table', { name: /Azioni e letture/ })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Accessi', exact: true }).click();
  const access = page.getByRole('table', { name: /Accessi al registro/ });
  await expect(access).toBeVisible();
  // This very sign-in of the principal is in the list.
  await expect(access.getByRole('row', { name: /Accesso.*Password/ }).first()).toBeVisible();
  await expectAccessible(page);
});

test('la segreteria non consulta il registro delle azioni', async ({ page }) => {
  const school = demo();
  await signInWithPassword(page, school.secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  await expect(page.getByRole('link', { name: 'Registro delle azioni' })).toHaveCount(0);
  await page.goto('/segreteria/registro-azioni');
  await expect(page.getByText('Il registro delle azioni è della presidenza.')).toBeVisible();
  await expectAccessible(page);
});
