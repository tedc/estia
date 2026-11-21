import { expect, type Locator, type Page, test } from '@playwright/test';
import { demo, signInWithPassword, signInWithSpid } from './fixtures';

// What axe does not check by itself (audit of 20/11, A11Y-3, A11Y-4, A11Y-12, A11Y-18): the
// focus outline of our own controls, the contrast of borders and pressed states, the width at
// 320 px, the information that is not only a colour, and the printed sheet with the dark theme.

/** WCAG contrast of two CSS colours (variables allowed) as the page resolves them. */
async function contrast(page: Page, fg: string, bg: string): Promise<number> {
  return page.evaluate(
    ([a, b]) => {
      const rgb = (c: string) => {
        const el = document.createElement('i');
        el.style.color = c;
        document.body.append(el);
        const parts = (getComputedStyle(el).color.match(/[\d.]+/g) ?? []).map(Number);
        el.remove();
        return parts.slice(0, 3);
      };
      const lum = (c: number[]) =>
        c
          .map((v) => v / 255)
          .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
          .reduce((sum, v, i) => sum + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
      const [x, y] = [lum(rgb(a)), lum(rgb(b))];
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    },
    [fg, bg] as const,
  );
}

/** The element that has the focus now shows a solid outline of at least 2 px, 3:1 on the page. */
async function expectFocusOutline(page: Page, target: Locator): Promise<void> {
  const style = await target.evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      style: s.outlineStyle,
      width: Number.parseFloat(s.outlineWidth),
      color: s.outlineColor,
    };
  });
  expect(style.style).not.toBe('none');
  expect(style.width).toBeGreaterThanOrEqual(2);
  expect(await contrast(page, style.color, 'var(--bg)')).toBeGreaterThanOrEqual(3);
}

/** Presses Tab until `target` has the focus, as a keyboard user does. */
async function tabTo(page: Page, target: Locator, max = 40): Promise<void> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error('Il Tab non arriva al campo');
}

test('A11Y-3: focus visibile sui campi, le caselle, le liste e il calendario', async ({ page }) => {
  await page.goto('/accedi');
  const email = page.getByLabel('Email');
  await tabTo(page, email);
  await expectFocusOutline(page, email);

  await signInWithPassword(page, demo().secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    // Borders of fields, boxes and grade cells: at least 3:1 (WCAG 1.4.11).
    for (const bg of ['var(--bg)', 'var(--surface)'])
      expect(await contrast(page, 'var(--control-border)', bg)).toBeGreaterThanOrEqual(3);
  }
  await page.emulateMedia({ colorScheme: 'light' });

  await page.goto('/segreteria/parametri');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // A check box: the real input is hidden, the drawn box shows the focus.
  const box = page.locator('label.f-check:not([data-disabled])').first();
  await box.scrollIntoViewIfNeeded();
  // Reached from the keyboard: one step back and one forward (React Aria marks the focus as
  // visible only after a key).
  await box.locator('input').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expectFocusOutline(page, box.locator('.f-box'));
  expect(
    await box
      .locator('.f-box')
      .evaluate((el) => getComputedStyle(el).borderTopColor)
      .then((c) => contrast(page, c, 'var(--bg)')),
  ).toBeGreaterThanOrEqual(3);

  // An option of a list, reached with the arrows.
  const select = page
    .locator('.f-select:not(:disabled):has(.f-value:not([data-placeholder]))')
    .first();
  await select.focus();
  await page.keyboard.press('ArrowDown');
  const option = page.locator('.f-option[data-focused]');
  await expect(option).toHaveCount(1);
  await expectFocusOutline(page, option);
  await page.keyboard.press('Escape');

  // A day of the calendar, opened from the keyboard.
  await page.goto('/segreteria/orario');
  const calendar = page.locator('.f-date-button').first();
  await calendar.focus();
  await page.keyboard.press('Enter');
  const day = page.locator('.f-cal-day[data-focus-visible]');
  await expect(day).toHaveCount(1);
  await expectFocusOutline(page, day);
  await page.keyboard.press('Escape');

  // Date segments: targets of at least 24×24 px (WCAG 2.5.8).
  const segment = page.locator('.f-segment:not([data-type="literal"])').first();
  const size = await segment.boundingBox();
  expect(size?.width).toBeGreaterThanOrEqual(24);
  expect(size?.height).toBeGreaterThanOrEqual(24);
});

test('A11Y-4: niente scorrimento orizzontale a 320 px, in chiaro e in scuro', async ({
  browser,
}) => {
  const school = demo();
  const pages: [string, string[]][] = [
    [
      school.secretaryEmail,
      ['/segreteria/parametri', '/segreteria/supplenze', '/segreteria/orario'],
    ],
    [school.teacherEmail, [`/classi/${school.classId}`, `/classi/${school.classId}/scrutinio`]],
  ];
  for (const [email, paths] of pages) {
    const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
    const page = await context.newPage();
    await signInWithPassword(page, email);
    await expect(page).not.toHaveURL(/\/accedi/);
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByRole('status').filter({ hasText: /^Carico|Apro/ })).toHaveCount(0);
      for (const scheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        const width = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(width, `${path} (${scheme})`).toBeLessThanOrEqual(320);
      }
      await page.emulateMedia({ colorScheme: 'light' });
    }
    await context.close();
  }
});

test('A11Y-12: il limite delle assenze è scritto, non solo colorato', async ({ page, context }) => {
  // The status comes from the API with the thresholds of the school: here it is set on the way.
  let status: 'at_risk' | 'over_limit' = 'at_risk';
  await page.route('**/students/*/overview', async (route) => {
    const response = await route.fetch();
    const body = await response.json();
    body.validity = {
      ...body.validity,
      status,
      allowedAbsentMinutes: 12_000,
      countedAbsentMinutes: status === 'at_risk' ? 11_280 : 12_600,
      remainingMinutes: status === 'at_risk' ? 720 : 0,
    };
    await route.fulfill({ response, json: body });
  });
  await signInWithSpid(context, demo().guardianCookie);
  await page.goto('/');
  await expect(page).toHaveURL(/\/famiglia\/stu_/);
  const home = new URL(page.url()).pathname;
  await expect(page.getByText('A rischio: restano 12 h').first()).toBeVisible();
  status = 'over_limit';
  await page.goto(`${home}/assenze`);
  await expect(page.getByText(/Limite superato: serve una deroga del consiglio/)).toBeVisible();
});

test('A11Y-12: appello, scelte premute, oggi nell’orario e numeri del menu', async ({ page }) => {
  const school = demo();
  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);

  // The strip of the last 30 days in words, with its legend.
  await page.goto(`/classi/${school.classId}`);
  await expect(
    page
      .getByText(/^\d+ assenz[ae], \d+ entrat[ae] o uscit[ae] fuori orario negli ultimi 30 giorni$/)
      .first(),
  ).toBeAttached();
  await expect(page.locator('.heat-legend')).toContainText('assenza');
  await expect(page.locator('.heat-legend')).toContainText('entrata o uscita fuori orario');

  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    // The marks of a pressed choice: at least 3:1 on the background (WCAG 1.4.11).
    expect(await contrast(page, 'var(--green)', 'var(--bg)')).toBeGreaterThanOrEqual(3);
    expect(await contrast(page, 'var(--accent)', 'var(--bg)')).toBeGreaterThanOrEqual(3);
  }
  await page.emulateMedia({ colorScheme: 'light' });

  // «Presente» pressed carries a tick and a bar, not only a green text.
  const present = page.locator('.presence button.p[aria-pressed="true"]').first();
  if ((await present.count()) > 0) {
    const mark = await present.evaluate((el) => ({
      tick: getComputedStyle(el, '::before').content,
      shadow: getComputedStyle(el).boxShadow,
    }));
    expect(mark.tick).toContain('✓');
    expect(mark.shadow).toContain('inset');
  }

  // Today in the weekly timetable, in words and for screen readers.
  const weekday = new Date().getDay();
  if (weekday >= 1 && weekday <= 5) {
    await page.goto('/orario');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const today = page.locator('th[aria-current="date"]').first();
    await expect(today).toContainText('(oggi)');
  }

  // The count next to a menu item says what it counts.
  await page.goto('/oggi');
  const counts = page.locator('.nav-item .count .sr-only');
  for (const text of await counts.allTextContents()) expect(text).toMatch(/^, \d+ \S/);
});

test('A11Y-12: la scelta a segmenti premuta ha una barra d’accento', async ({ page }) => {
  await signInWithPassword(page, demo().secretaryEmail);
  await expect(page).toHaveURL(/\/segreteria$/);
  await expect(
    page.getByRole('link', { name: /^Classi e cattedre\s*, \d+ class[ei]$/ }),
  ).toBeVisible();
  await page.goto('/segreteria/persone');
  const pressed = page.locator('.tabs [aria-pressed="true"]').first();
  await expect(pressed).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    expect(await pressed.evaluate((el) => getComputedStyle(el).boxShadow)).toContain('inset');
  }
});

test('A11Y-18: la stampa con il tema scuro resta leggibile sulla carta', async ({ page }) => {
  const school = demo();
  await signInWithPassword(page, school.teacherEmail);
  await expect(page).toHaveURL(/\/oggi$/);
  await page.goto(`/classi/${school.classId}/evacuazione`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /^Carico|Apro/ })).toHaveCount(0);
  await page.emulateMedia({ colorScheme: 'dark', media: 'print' });
  expect(
    await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme),
  ).toContain('light');
  // Every printed text against the paper under it: its nearest background, white by default.
  const worst = await page.evaluate(() => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = (c: number[]) =>
      c
        .slice(0, 3)
        .map((v) => v / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
    const ground = (el: Element | null): number[] => {
      for (let e = el; e; e = e.parentElement) {
        const c = rgb(getComputedStyle(e).backgroundColor);
        if (c.length >= 3 && (c[3] ?? 1) > 0.5) return c;
      }
      return [255, 255, 255];
    };
    let low = { ratio: 21, text: '' };
    for (const el of document.querySelectorAll('body *')) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
      if (!own || el.closest('.sr-only') || el.getClientRects().length === 0) continue;
      const s = getComputedStyle(el);
      if (s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
      const [x, y] = [lum(rgb(s.color)), lum(ground(el))];
      const ratio = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
      if (ratio < low.ratio) low = { ratio, text: el.textContent?.trim().slice(0, 40) ?? '' };
    }
    return low;
  });
  expect(worst.ratio, worst.text).toBeGreaterThanOrEqual(4.5);
});
