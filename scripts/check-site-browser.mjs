import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { buildSite } from './build-site.mjs';

// Reuse the webapp's existing browser tooling; the public site has no dependencies.
const require = createRequire(new URL('../apps/web/package.json', import.meta.url));
const { chromium } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const root = buildSite();
const pages = ['index', 'progetto', 'funzioni', 'sviluppo', 'domande'];
const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
};
const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    if (!url.pathname.startsWith('/registro/')) throw new Error('Not found');
    const filename = path.resolve(
      root,
      decodeURIComponent(url.pathname.slice('/registro/'.length)) || 'index.html',
    );
    if (path.relative(root, filename).startsWith('..')) throw new Error('Not found');
    const contents = await readFile(filename);
    response.writeHead(200, {
      'Content-Type': types[path.extname(filename)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(contents);
  } catch {
    response.writeHead(404);
    response.end();
  }
});

let browser;
let checks = 0;
let incomplete = 0;
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}/registro/`;
try {
  browser = await chromium.launch();
  const context = await browser.newContext({ reducedMotion: 'no-preference' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`);
  });
  await page.addInitScript(() => {
    window.motionCalls = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      window.motionCalls.push({
        tag: this.tagName,
        section: this.closest('section')?.className || '',
        footer: Boolean(this.closest('footer')),
      });
      return animate.apply(this, args);
    };
  });

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of pages) {
      await page.goto(`${base}${name}.html`);
      await page.waitForFunction(() => document.documentElement.dataset.motionReady === 'true');
      await page.waitForTimeout(100);
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < height; y += 550) {
        await page.evaluate((offset) => window.scrollTo(0, offset), y);
        await page.waitForTimeout(80);
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
          `${name} ${width}: overflow during motion`,
        );
      }
      await page.locator('footer').scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      const calls = await page.evaluate(() => window.motionCalls);
      assert.ok(
        calls.some((call) => call.tag === 'H1'),
        `${name}: heading never animated`,
      );
      assert.ok(
        calls.some((call) => /chapter|faq-item|project-gallery/.test(call.section)),
        `${name}: middle sections never animated`,
      );
      assert.ok(
        calls.some((call) => call.footer),
        `${name}: footer never animated`,
      );
      assert.ok(
        await page
          .locator('.reading-progress')
          .evaluate(
            (element) => Number(element.style.getPropertyValue('--reading-progress')) > 0.8,
          ),
      );
      await page.locator('[data-motion-toggle]').click();
      await page.waitForTimeout(100);
      assert.equal(await page.locator('html').getAttribute('data-motion-ready'), 'false');
      assert.deepEqual(
        await page.evaluate(() =>
          document
            .getAnimations()
            .filter((animation) => animation.playState === 'running')
            .map((animation) => ({
              target: animation.effect?.target?.className,
              type: animation.constructor.name,
              name: animation.animationName || animation.transitionProperty,
            })),
        ),
        [],
      );
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      assert.deepEqual(
        result.violations.map((violation) => violation.id),
        [],
        `${name} ${width}: axe violations`,
      );
      incomplete += result.incomplete.length;
      console.log(
        `${name} ${width}px: heading, sections, footer, progress, pause and axe passed (${calls.length} animations observed)`,
      );
      checks++;
    }
  }

  for (const width of [320, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ['index', 'funzioni']) {
      await page.goto(`${base}${name}.html`);
      await page.waitForTimeout(400);
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        `${name} ${width}: overflow ${JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('main *')].map((element) => ({ class: element.className, right: element.getBoundingClientRect().right })).filter((element) => element.right > window.innerWidth + 1)))}`,
      );
      checks++;
    }
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`${base}index.html`);
  await page.waitForFunction(
    () => document.querySelector('[data-scene-plane]').dataset.sceneStep === '1',
  );
  await page.waitForFunction(
    () => Number(getComputedStyle(document.querySelector('.scene-transfer')).opacity) > 0.5,
  );
  const start = await page.locator('.scene-transfer').boundingBox();
  await page.waitForTimeout(300);
  const end = await page.locator('.scene-transfer').boundingBox();
  assert.ok(Math.hypot(end.x - start.x, end.y - start.y) > 10, 'Envelope does not actually travel');
  await page.waitForFunction(
    () => document.querySelector('[data-scene-plane]').dataset.sceneStep === '2',
  );
  await page.locator('[data-toggle-scene]').click();
  const step = await page.locator('[data-scene-plane]').getAttribute('data-scene-step');
  await page.waitForTimeout(2800);
  assert.equal(await page.locator('[data-scene-plane]').getAttribute('data-scene-step'), step);
  await page.locator('[data-motion-toggle]').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('html').getAttribute('data-motion-ready'), 'false');
  await page.locator('[data-role-button="famiglia"]').click();
  assert.equal(await page.locator('[data-role-panel]:visible').count(), 1);
  assert.equal(await page.locator('#vista-famiglia').isVisible(), true);
  assert.deepEqual(
    await page.evaluate(() =>
      document
        .getAnimations()
        .filter((animation) => animation.playState === 'running')
        .map((animation) => ({
          target: animation.effect?.target?.className,
          type: animation.constructor.name,
          name: animation.animationName || animation.transitionProperty,
        })),
    ),
    [],
  );
  checks++;

  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.locator('[data-motion-toggle]').isVisible(), false);
  assert.equal(await page.locator('[data-motion-note]').isVisible(), true);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  assert.equal(await page.locator('[data-role-panel]:visible').count(), 3);
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  assert.equal(await page.locator('[data-role-panel]:visible').count(), 1);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('[data-motion-toggle]').click();
  assert.equal(await page.locator('html').getAttribute('data-motion-ready'), 'true');
  checks++;

  const reducedContext = await browser.newContext({ reducedMotion: 'reduce' });
  const reducedPage = await reducedContext.newPage();
  for (const name of pages) {
    await reducedPage.goto(`${base}${name}.html`);
    await reducedPage.waitForFunction(
      () => document.documentElement.dataset.motionReady === 'false',
    );
    assert.equal(await reducedPage.locator('[data-motion-toggle]').isVisible(), false);
    await reducedPage.locator('footer').scrollIntoViewIfNeeded();
    assert.equal(
      await reducedPage.evaluate(
        () =>
          document.getAnimations().filter((animation) => animation.playState === 'running').length,
      ),
      0,
    );
    checks++;
  }
  await reducedContext.close();

  const staticContext = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await staticContext.newPage();
  for (const name of pages) {
    await staticPage.goto(`${base}${name}.html`);
    assert.equal(await staticPage.locator('h1').isVisible(), true);
    assert.equal(await staticPage.locator('[data-motion-toggle]').isVisible(), false);
    if (name === 'index')
      assert.equal(await staticPage.locator('[data-role-panel]:visible').count(), 3);
    checks++;
  }
  await staticContext.close();
  assert.deepEqual(errors, [], 'Runtime or HTTP errors');
  console.log(
    `site: ${checks} browser scenarios passed; ${incomplete} axe incomplete rule results remain for manual review (no rules excluded)`,
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
