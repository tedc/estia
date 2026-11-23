import { expect, type Page, test } from '@playwright/test';
import { type LessonDeck, sampleDeck } from '@registro/lesson-deck';
import { expectAccessible } from './a11y';
import { FakeDecks } from './fake-drawer';
import { fakeSession } from './fake-session';

/**
 * LEZ-7: «Lezioni» inside the register, with the teacher's session and the drawer (answered by the
 * test in memory, with the merge of the API). The list, a lesson opened at its latest version, a
 * version saved, a save on an older version merged by the register, a true conflict answered field
 * by field («tutti e due nella regia»), a new lesson, a copy and a withdrawal with its reason.
 * Axe at every screen. Invented lessons only.
 */

const TOOL = process.env.E2E_INSIDE_URL as string;
const SESSION = process.env.E2E_FAKE_SESSION as string;

const withText = (deck: LessonDeck, id: string, text: string): LessonDeck => ({
  ...deck,
  slides: deck.slides.map((s) => (s.id === id ? { ...s, text } : s)),
});

async function writeOnSlide(page: Page, title: string, text: string) {
  await page.locator('.scrivi-list .scrivi-slide', { hasText: title }).click();
  await page.locator('.scrivi-current').getByLabel('Testo proiettato').fill(text);
}

const save = (page: Page) =>
  page.getByRole('complementary').getByRole('button', { name: 'Salva', exact: true }).click();

test('the lessons of the drawer: open, save, merge, choose, new, copy, withdraw', async ({
  page,
}) => {
  const drawer = new FakeDecks();
  const item = drawer.add('Il ciclo dell’acqua', sampleDeck(), 'Prime/Scienze');
  await fakeSession(page, TOOL, SESSION, drawer);

  await page.goto('/scrivi/');
  await expect(page.getByRole('heading', { name: 'Le tue lezioni', level: 1 })).toBeVisible();
  await expect(page.getByText('Prime › Scienze · 2 slide · versione 1')).toBeVisible();
  await expect(page.getByText(/Dentro il registro di Istituto di prova/)).toBeVisible();
  // No Drive and no «Salva su file» inside the register.
  await expect(page.getByRole('button', { name: /Drive/ })).toHaveCount(0);
  await expectAccessible(page);

  // Open the latest version: the editor, and the side «Nel registro».
  await page.getByRole('button', { name: 'Apri «Il ciclo dell’acqua»' }).click();
  await expect(page.getByRole('heading', { name: 'Scrivi la lezione', level: 1 })).toBeVisible();
  await expect(page.getByLabel('Titolo della lezione')).toHaveValue('Il ciclo dell’acqua');
  await expect(page.locator('.tool-save-state')).toContainText('Versione 1 nel registro.');
  await expectAccessible(page);

  // A change is a version.
  await writeOnSlide(page, 'Dove finisce', 'Ieri una pozzanghera, oggi niente.');
  await expect(page.getByText(/Modifiche non salvate nel registro/)).toBeVisible();
  await save(page);
  await expect(page.getByText('Salvata la versione 2 nel registro.')).toBeVisible();
  await expect(page.locator('.tool-save-state')).toContainText('Versione 2 nel registro.');
  expect(drawer.items[0]?.versions).toHaveLength(2);

  // Another tab saved version 3 on another slide: ⌘S here merges, and the page takes the merge.
  drawer.saveElsewhere(
    item.id,
    withText(
      withText(sampleDeck(), 's1', 'Ieri una pozzanghera, oggi niente.'),
      's2',
      'Scritto in un’altra scheda.',
    ),
  );
  await writeOnSlide(page, 'Dove finisce', 'Ieri una pozzanghera; oggi è sparita.');
  await page.keyboard.press('ControlOrMeta+s');
  await expect(
    page.getByText('Salvata la versione 4: unita con la versione 3, salvata nel frattempo.'),
  ).toBeVisible();
  await page.locator('.scrivi-list .scrivi-slide', { hasText: 'Quattro passaggi' }).click();
  await expect(page.locator('.scrivi-current').getByLabel('Testo proiettato')).toHaveValue(
    'Scritto in un’altra scheda.',
  );

  // The same field changed in the register meanwhile: asked, field by field; nothing written over.
  drawer.saveElsewhere(
    item.id,
    withText(drawer.latest(item.id), 's1', 'Il testo dell’altra scheda.'),
  );
  await writeOnSlide(page, 'Dove finisce', 'Il testo di questa pagina.');
  await save(page);
  const dialog = page.getByRole('dialog', { name: 'La lezione è cambiata nel registro' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Il testo dell’altra scheda.')).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'mio (qui)' })).toBeChecked();
  expect(drawer.items[0]?.versions).toHaveLength(5);
  await expectAccessible(page);
  await dialog.getByRole('radio', { name: 'tutti e due nella regia' }).check();
  await dialog.getByRole('button', { name: 'Salva con queste scelte' }).click();
  await expect(page.getByText('Salvata la versione 6 nel registro.')).toBeVisible();
  const saved = drawer.latest(item.id);
  const s1 = saved.slides.find((s) => s.id === 's1');
  expect(s1?.text).toBe('Il testo di questa pagina.');
  expect(s1?.notes.private.direction).toContain('Il testo dell’altra scheda.');

  // A new lesson: the first save makes it in the drawer.
  await page.getByRole('button', { name: 'Le tue lezioni' }).click();
  await page.getByRole('button', { name: 'Nuova lezione' }).click();
  await page.getByLabel('Titolo della lezione').fill('Le stagioni inventate');
  await save(page);
  await expect(page.getByText('Salvata tra le tue lezioni del registro.')).toBeVisible();
  expect(drawer.items.map((i) => i.title)).toEqual([
    'Il ciclo dell’acqua',
    'Le stagioni inventate',
  ]);

  // A copy opens at once; a withdrawal asks the reason, and the lesson is found again.
  await page.getByRole('button', { name: 'Le tue lezioni' }).click();
  await page.getByRole('button', { name: 'Duplica «Il ciclo dell’acqua»' }).click();
  await expect(page.getByLabel('Titolo della lezione')).toHaveValue('Il ciclo dell’acqua');
  await expect(page.getByText(/«Il ciclo dell’acqua \(copia\)»: una copia nuova/)).toBeVisible();
  await page.getByRole('button', { name: 'Le tue lezioni' }).click();
  await page.getByRole('button', { name: 'Ritira «Le stagioni inventate»' }).click();
  const withdraw = page.getByRole('dialog', { name: 'Ritirare «Le stagioni inventate»?' });
  await withdraw.getByLabel(/Perché la ritiri/).fill('rifatta con un’altra scaletta');
  await withdraw.getByRole('button', { name: 'Ritira la lezione' }).click();
  await expect(page.getByText(/«Le stagioni inventate» ritirata/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Apri «Le stagioni inventate»' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Lezioni ritirate' }).click();
  await expect(page.getByText(/motivo: rifatta con un’altra scaletta/)).toBeVisible();
  await expectAccessible(page);
});

test('alone when no session answers: the editor as before', async ({ page }) => {
  await page.route(`${SESSION}/**`, (route) => route.fulfill({ status: 401, body: '{}' }));
  await page.goto('/scrivi/');
  await expect(page.getByRole('heading', { name: 'Scrivi la lezione', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Le tue lezioni' })).toHaveCount(0);
});
