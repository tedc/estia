import { expect, test } from '@playwright/test';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// DOC-4: the office asks every teaching post for the work plan by the deadline the template
// proposes, sees who is late, records one handed in on paper; the teacher sees it in «Documenti»,
// fills it and hands it in with «Consegna», and the office sees it handed in, late.
test('consegne: la segreteria chiede il piano di lavoro, il docente lo consegna', async ({
  browser,
}) => {
  const officeContext = await browser.newContext();
  const office = await officeContext.newPage();
  await signInWithPassword(office, demo().secretaryEmail);
  await expect(office).toHaveURL(/\/segreteria$/);
  await office.goto('/segreteria/consegne');
  await office.getByRole('button', { name: /Modello$/ }).click();
  await office.getByRole('option', { name: 'Piano di lavoro annuale' }).click();
  await office.getByLabel('Titolo').fill('Piani di lavoro (prova e2e)');
  await expectAccessible(office);
  await office.getByRole('button', { name: 'Crea la consegna' }).click();
  await expect(office.getByRole('status').filter({ hasText: 'Consegna creata' })).toBeVisible();
  await expect(office.getByRole('heading', { name: 'Piani di lavoro (prova e2e)' })).toBeVisible();
  // The deadline the template proposes, 31 October, is past: who has not handed in is late.
  await expect(office.getByText(/entro il 31\/10\//)).toBeVisible();
  const rossi = office.getByRole('row', { name: /Prof\. Rossi/ }).first();
  await expect(rossi.getByText('In ritardo')).toBeVisible();
  await expectAccessible(office);

  // A plan of another teacher arrived on paper: recorded here, it counts as handed in.
  const other = office
    .getByRole('row')
    .filter({ hasNotText: 'Prof. Rossi' })
    .filter({ has: office.getByRole('button', { name: /^Consegnato su carta/ }) })
    .first();
  await other.getByRole('button', { name: /^Consegnato su carta/ }).click();
  await expectAccessible(office);
  await office.getByRole('button', { name: 'Registra la consegna su carta' }).click();
  await expect(
    office.getByRole('status').filter({ hasText: 'Consegna su carta registrata' }),
  ).toBeVisible();
  await expect(office.getByText('(su carta)').first()).toBeVisible();

  // The teacher finds it in «Documenti», fills it from the register and hands it in.
  const teacherContext = await browser.newContext();
  const teacher = await teacherContext.newPage();
  await signInWithPassword(teacher, demo().teacherEmail);
  await teacher.waitForURL(/\/oggi$/);
  await teacher.goto('/documenti');
  const asked = teacher.getByRole('heading', { name: 'Da consegnare alla segreteria' });
  await expect(asked).toBeVisible();
  await teacher
    .getByRole('button', {
      name: `Compila: Piani di lavoro (prova e2e), ${demo().className}, Storia dell’arte`,
    })
    .click();
  await expect(teacher.getByRole('status').filter({ hasText: 'Bozza preparata' })).toBeVisible();
  await expectAccessible(teacher);
  await teacher.getByRole('button', { name: 'Consegna', exact: true }).click();
  await expect(
    teacher.getByRole('status').filter({ hasText: 'Documento consegnato' }),
  ).toBeVisible();

  await office.reload();
  await expect(
    office
      .getByRole('row', { name: new RegExp(`^${demo().className} Storia dell’arte Prof\\. Rossi`) })
      .getByText('Consegnato in ritardo'),
  ).toBeVisible();
  await expect(office.getByText(/\(nel registro\)/).first()).toBeVisible();

  // Made by mistake: cancelled with a reason, it stays, marked cancelled.
  await office.getByRole('button', { name: 'Annulla la consegna', exact: true }).click();
  await office.getByLabel('Motivo').fill('Prova della consegna');
  await office
    .getByRole('dialog')
    .getByRole('button', { name: 'Annulla la consegna', exact: true })
    .click();
  await expect(office.getByRole('status').filter({ hasText: 'Consegna annullata' })).toBeVisible();
  await expect(office.getByText('Annullata: Prova della consegna')).toBeVisible();
  await expectAccessible(office);
  await officeContext.close();
  await teacherContext.close();
});
