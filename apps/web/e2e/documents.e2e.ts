import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// DOC-3: a document filled from a template of the school, prefilled by the register, saved in
// versions, handed in and cancelled with a reason (it stays, marked cancelled).
test('documenti: il docente compila un modello della scuola, lo consegna e lo annulla', async ({
  page,
}) => {
  await signInWithPassword(page, demo().teacherEmail);
  await page.waitForURL(/\/oggi$/);
  await page.goto('/documenti');
  const block = page.getByRole('heading', { name: /Relazione finale disciplinare/ });
  await expect(block).toBeVisible();
  await page
    .getByRole('button', {
      // The art post: the teacher also teaches Italian here, without signed lessons.
      name: `Compila: Relazione finale disciplinare, ${demo().className}, Storia dell’arte`,
    })
    .click();
  await expect(page.getByRole('status').filter({ hasText: 'Bozza preparata' })).toBeVisible();
  // The register filled the class and the topics of the signed lessons.
  await expect(page.getByLabel('Classe', { exact: true })).toHaveValue(demo().className);
  await expect(page.getByLabel('Argomenti svolti')).toHaveValue(/Il Partenone/);
  await page.getByLabel('Profilo della classe (obbligatorio)').fill('Classe partecipe e curiosa.');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Salva una nuova versione' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Nuova versione salvata' }),
  ).toBeVisible();
  await expect(page.getByText(/versione 2 di/)).toBeVisible();
  await page.getByRole('button', { name: 'Consegna', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Documento consegnato' })).toBeVisible();
  await page.getByRole('button', { name: 'Annulla il documento' }).click();
  await page.getByLabel('Motivo').fill('Consegnata la relazione della classe sbagliata');
  await expectAccessible(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Annulla il documento' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Documento annullato' })).toBeVisible();
  await expect(
    page.getByText(/Annullato da .*: Consegnata la relazione della classe sbagliata/),
  ).toBeVisible();
  await expect(
    page.getByText('Annullato: Consegnata la relazione della classe sbagliata'),
  ).toBeVisible();
  await expectAccessible(page);
});

// DOC-3, point 3 for the four kinds of before: a work plan drafted by mistake is cancelled with
// a reason, stays readable as cancelled, and a new one can be started on the same post.
test('documenti: il docente annulla con motivo un piano di lavoro e ne comincia un altro', async ({
  page,
}) => {
  await signInWithPassword(page, demo().teacherEmail);
  await page.waitForURL(/\/oggi$/);
  await page.goto('/documenti');
  const start = page.getByRole('button', { name: /^Comincia: Piano di lavoro, / }).first();
  const label = ((await start.getAttribute('aria-label')) ?? '').replace(/^Comincia: /, '');
  await start.click();
  await expect(page.getByRole('status').filter({ hasText: 'Bozza creata' })).toBeVisible();
  await page.getByRole('button', { name: 'Annulla il documento' }).click();
  await page.getByLabel('Motivo').fill('Cominciato sulla cattedra sbagliata');
  await expectAccessible(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Annulla il documento' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Documento annullato' })).toBeVisible();
  await expect(
    page.getByText(/Annullato da .*: Cominciato sulla cattedra sbagliata/),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Salva una nuova versione' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: `Comincia: ${label}` })).toBeVisible();
  await expectAccessible(page);
});
