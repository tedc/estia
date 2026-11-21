import { expect, test } from '@playwright/test';
import { signIn } from './demo-school';
import { demo, expectAccessible, signInWithPassword } from './fixtures';

// ORD-8: in the primaria everyday tests get a judgement, chosen with one key; no average.
test.describe('giudizi della primaria', () => {
  let classId = '';
  const pupil = { givenName: 'Sofia', familyName: 'Galante' };

  test.beforeAll(async () => {
    const d = demo();
    const office = await signIn(d.secretaryEmail, d.schoolId);
    const teacher = await signIn(d.teacherEmail, d.schoolId);
    const me = await teacher.get<{ user: { id: string } }>('/me');
    const [year] = await office.get<{ id: string; startsOn: string }[]>('/school-years');
    if (!year) throw new Error('no school year');
    const [subject] = await office.get<{ id: string }[]>('/subjects');
    if (!subject) throw new Error('no subject');
    const section = `G${Date.now().toString(36).slice(-3).toUpperCase()}`;
    ({ id: classId } = await office.post<{ id: string }>('/classes', {
      schoolYearId: year.id,
      schoolLevel: 'primaria',
      level: 2,
      section,
    }));
    await office.post('/teachings', {
      schoolYearId: year.id,
      teacherId: me.user.id,
      classGroupId: classId,
      subjectId: subject.id,
    });
    const { id: studentId } = await office.post<{ id: string }>('/students', {
      ...pupil,
      birthDate: '2019-04-11',
    });
    await office.post('/enrollments', {
      studentId,
      classGroupId: classId,
      startsOn: year.startsOn,
    });
  });

  test('dà un giudizio con un tasto e mostra l’andamento, non la media', async ({ page }) => {
    await signInWithPassword(page, demo().teacherEmail);
    await expect(page).toHaveURL(/\/oggi$/);
    await page.goto(`/classi/${classId}/voti`);
    await expect(page.getByRole('heading', { name: /^Giudizi di / })).toBeVisible();
    await expect(page.getByText(/1 Ottimo, 2 Distinto, 3 Buono/)).toBeVisible();
    await expect(page.getByText('Media della classe')).toHaveCount(0);
    await page.getByRole('button', { name: 'Nuova prova per tutti' }).click();
    const cell = page.getByLabel(new RegExp(`^Giudizio di ${pupil.familyName} ${pupil.givenName}`));
    await cell.focus();
    await page.keyboard.press('2');
    await expect(page.getByRole('status').filter({ hasText: 'Giudizio registrato' })).toBeVisible();
    const row = page.getByRole('row', { name: new RegExp(pupil.familyName) });
    await expect(row.getByRole('button', { name: 'Distinto: annulla il giudizio' })).toBeVisible();
    await expectAccessible(page);

    await row.getByRole('button', { name: 'Distinto: annulla il giudizio' }).click();
    await page.getByLabel('Motivo').fill('Alunna sbagliata');
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Annulla l’atto' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Giudizio annullato' })).toBeVisible();
    await expect(
      row.getByRole('button', { name: 'Distinto, annullato: annulla il giudizio' }),
    ).toBeDisabled();

    // A new judgement in the same test, then the pupil's page: judgements and trend, no mean.
    await cell.focus();
    await page.keyboard.press('1');
    await expect(row.getByRole('button', { name: 'Ottimo: annulla il giudizio' })).toBeVisible();
    await row.getByRole('link', { name: `${pupil.familyName} ${pupil.givenName}` }).click();
    const block = page.getByRole('region', { name: 'Andamento per materia' });
    await expect(
      page.getByText('Le prove si valutano con i giudizi', { exact: false }),
    ).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Ottimo', exact: true })).toBeVisible();
    await expect(block.getByRole('columnheader', { name: 'Media' })).toHaveCount(0);
    await expectAccessible(page);
  });
});
