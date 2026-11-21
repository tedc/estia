import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// The page «Strumenti» of the register (TOOL-3): the tools of the school as the register lists
// them, then the proposals to confirm.

test('la pagina Strumenti elenca gli strumenti della scuola, poi le proposte (TOOL-3)', async ({
  page,
}) => {
  await signInWithPassword(page, demo().teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page
    .getByRole('complementary', { name: 'Menu del registro' })
    .getByRole('link', { name: 'Strumenti', exact: true })
    .click();
  await expect(page).toHaveURL(/\/strumenti$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Strumenti' })).toBeVisible();
  await expect(page).toHaveTitle('Strumenti | Estia');
  const list = page.getByRole('list', { name: 'Strumenti' });
  for (const name of ['Supplenze', 'Orario'])
    await expect(list.getByRole('heading', { level: 3, name })).toBeVisible();
  await expect(list.getByText('Componi le verifiche').first()).toBeVisible();
  // The proposals stay below the list.
  await expect(page.getByRole('heading', { name: 'Voti proposti' })).toBeVisible();
  await expectAccessible(page);
});
