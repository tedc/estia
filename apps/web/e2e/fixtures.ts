import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { type BrowserContext, expect, type Locator, type Page } from '@playwright/test';
import type { DemoSchool } from './demo-school';

export function demo(): DemoSchool {
  return JSON.parse(readFileSync(join(__dirname, '.demo-school.json'), 'utf8')) as DemoSchool;
}

/** Signs in with the password form, as a member of staff does. */
export async function signInWithPassword(page: Page, email: string): Promise<void> {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(demo().password);
  await page.getByRole('button', { name: 'Accedi' }).click();
}

/** Families enter with SPID: the session made by the demo script stands in for it. */
export async function signInWithSpid(context: BrowserContext, cookie: string): Promise<void> {
  await context.addCookies([
    {
      name: 'better-auth.session_token',
      value: cookie,
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
}

/** WCAG 2.1 AA checks of the page as it is now: no serious or critical violation. */
export async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('nextjs-portal')
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical',
  );
  expect(
    serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Chooses an option of a `SelectField` (components/fields.tsx): the button is named «value
 * label», the options carry their value in `data-key`.
 */
export async function pick(scope: Page | Locator, label: string, value: string): Promise<void> {
  const page = 'page' in scope ? scope.page() : scope;
  await scope.getByRole('button', { name: new RegExp(`${escapeRegExp(label)}$`) }).click();
  await page.locator(`[role="option"][data-key="${value}"]`).click();
}

/** Types a date (`YYYY-MM-DD`) into the segments of a `DateField`, as gg/mm/aaaa. */
export async function fillDate(scope: Page | Locator, label: string, iso: string): Promise<void> {
  const [y, m, d] = iso.split('-');
  await scope
    .getByRole('group', { name: label, exact: true })
    .getByRole('spinbutton')
    .first()
    .click();
  await (('page' in scope ? scope.page() : scope) as Page).keyboard.type(`${d}${m}${y}`);
}

/** Types a time (`HH:MM`) into the segments of a `TimeField`. */
export async function fillTime(scope: Page | Locator, label: string, hhmm: string): Promise<void> {
  await scope
    .getByRole('group', { name: label, exact: true })
    .getByRole('spinbutton')
    .first()
    .click();
  await (('page' in scope ? scope.page() : scope) as Page).keyboard.type(hhmm.replace(':', ''));
}
