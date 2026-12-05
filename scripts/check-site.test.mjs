import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { buildSite } from './build-site.mjs';
import { checkSite } from './check-site.mjs';

const temporary = [];

function fixture() {
  const directory = mkdtempSync(join(tmpdir(), 'check-site-'));
  temporary.push(directory);
  const root = join(directory, 'site');
  mkdirSync(root);
  writeFileSync(join(root, 'index.html'), page());
  return root;
}

function page(body = '', current = 'index.html') {
  return `<!doctype html>
<html lang="it"><head><title>Test site</title>
<meta name="description" content="A small test site"></head><body>
<a class="skip-link" href="#main">Skip to content</a>
<nav><a href="${current}" aria-current="page">Home</a></nav>
<main id="main"><h1>Test</h1>${body}</main></body></html>`;
}

afterEach(() => {
  for (const directory of temporary.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe('checkSite', () => {
  it('checks the generated real site, with only public files and shared navigation/footer', () => {
    const root = buildSite();
    expect(checkSite(root)).toEqual([]);
    const pages = ['domande.html', 'funzioni.html', 'index.html', 'progetto.html', 'sviluppo.html'];
    const files = readdirSync(root, { recursive: true, withFileTypes: true });
    expect(files.filter((entry) => entry.isDirectory()).map((entry) => entry.name)).toEqual([
      'assets',
    ]);
    const names = files
      .filter((entry) => !entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    expect(names.filter((name) => name.endsWith('.html'))).toEqual(pages);
    for (const file of readdirSync(root, { recursive: true })) {
      if (file === 'assets' || pages.includes(file)) continue;
      expect(file).toMatch(/^assets\/[^/]+\.(?:css|js|svg|png|jpe?g|webp|ico|woff2?)$/);
    }

    let sharedNav;
    let sharedFooter;
    for (const name of pages) {
      const html = readFileSync(join(root, name), 'utf8');
      expect(html).not.toMatch(/\{\{|\{%|^\s*---\s*$/m);
      const navs = (html.match(/<nav\b[^>]*>[\s\S]*?<\/nav\s*>/gi) ?? []).filter((nav) =>
        /aria-label="(?:Navigazione principale|Esplora Estia)"/.test(nav),
      );
      expect(navs).toHaveLength(2);
      const nav = navs[0].replace(/\s+aria-current="page"/g, '');
      const footer = html.match(/<footer\b[^>]*>[\s\S]*?<\/footer\s*>/i)?.[0];
      expect(footer).toBeTruthy();
      sharedNav ??= nav;
      sharedFooter ??= footer;
      expect(nav).toBe(sharedNav);
      expect(footer).toBe(sharedFooter);
      for (const navigation of navs) {
        const links = [...navigation.matchAll(/\bhref="([^"]+)"/g)].map((match) => match[1]);
        expect(links.slice().sort()).toEqual(pages);
      }
    }
  }, 300_000);

  it('accepts a minimal site and ignores comments and external HTTPS/mailto URLs offline', () => {
    const root = fixture();
    writeFileSync(
      join(root, 'index.html'),
      page(`<!-- <a href="missing.html" id="main">ignored</a> -->
<a href="https://unreachable.invalid/path#remote">External</a>
<a href="mailto:hello@example.test">Mail</a>`),
    );
    expect(checkSite(root)).toEqual([]);
  });

  it('resolves nested pages, parent paths inside site, query strings and percent encoding', () => {
    const root = fixture();
    mkdirSync(join(root, 'nested'));
    writeFileSync(join(root, 'a #?.svg'), '<svg/>');
    writeFileSync(
      join(root, 'index.html'),
      page('<a href="nested/other.html?view=full#caf%C3%A9">Other</a>'),
    );
    writeFileSync(
      join(root, 'nested/other.html'),
      page(
        '<p id="café">Anchor</p><a href="../index.html?x=1#main">Home</a>' +
          '<img src="../a%20%23%3F.svg?v=1" alt="">',
        'other.html?nav=1',
      ),
    );
    expect(checkSite(root)).toEqual([]);
  });

  it.each(['missing.html', 'missing.svg', 'assets'])(
    'rejects missing files or directories: %s',
    (url) => {
      const root = fixture();
      mkdirSync(join(root, 'assets'));
      writeFileSync(join(root, 'index.html'), page(`<a href="${url}">Link</a>`));
      expect(checkSite(root).join('\n')).toMatch(/non risolvibile|non una directory/);
    },
  );

  it.each(['/index.html', '//example.test/a', '%2Findex.html', '\\index.html'])(
    'rejects root-relative links and assets: %s',
    (url) => {
      const root = fixture();
      writeFileSync(join(root, 'index.html'), page(`<img src="${url}" alt="">`));
      expect(checkSite(root).join('\n')).toContain('deve essere relativo');
    },
  );

  it.each(['../outside.svg', '%2e%2e/outside.svg', '../site-sibling/outside.svg'])(
    'rejects traversal outside the root: %s',
    (url) => {
      const root = fixture();
      writeFileSync(join(root, '../outside.svg'), '<svg/>');
      mkdirSync(join(root, '../site-sibling'));
      writeFileSync(join(root, '../site-sibling/outside.svg'), '<svg/>');
      writeFileSync(join(root, 'index.html'), page(`<img src="${url}" alt="">`));
      expect(checkSite(root).join('\n')).toContain('fuori da site');
    },
  );

  it('rejects assets that escape through a symlink', () => {
    const root = fixture();
    writeFileSync(join(root, '../outside.svg'), '<svg/>');
    symlinkSync('../outside.svg', join(root, 'escape.svg'));
    writeFileSync(join(root, 'index.html'), page('<img src="escape.svg" alt="">'));
    expect(checkSite(root).join('\n')).toContain('fuori da site (symlink)');
  });

  it('reports duplicate IDs and missing same-page and cross-page anchors', () => {
    const root = fixture();
    writeFileSync(
      join(root, 'index.html'),
      page('<p id="main">Duplicate</p><a href="#absent">A</a><a href="other.html#absent">B</a>'),
    );
    writeFileSync(join(root, 'other.html'), page('', 'other.html'));
    expect(checkSite(root)).toEqual([
      'index.html: id duplicato: main',
      'index.html: ancora inesistente: #absent',
      'index.html: ancora inesistente: other.html#absent',
    ]);
  });

  it.each(['', '#', 'TODO', '#TODO', 'fake.html', 'javascript:void(0)', '%ZZ', 'index.html#'])(
    'rejects placeholder, unsupported or malformed URLs: %s',
    (url) => {
      const root = fixture();
      writeFileSync(join(root, 'index.html'), page(`<a href="${url}">Broken</a>`));
      expect(checkSite(root).length).toBeGreaterThan(0);
    },
  );

  it.each([
    ['lang="it"', 'lang="en"', 'lang="it" richiesto'],
    ['<title>Test site</title>', '<title> </title>', 'title non vuoto'],
    ['content="A small test site"', 'content=" "', 'meta description'],
    ['<h1>Test</h1>', '', 'un solo h1'],
    ['<h1>Test</h1>', '<h1>One</h1><h1>Two</h1>', 'un solo h1'],
    ['href="#main"', 'href="#absent"', 'skiplink'],
    ['<main id="main">', '<main id="other">', 'skiplink'],
    ['aria-current="page"', '', 'esattamente un aria-current'],
    ['</nav>', '<a href="index.html" aria-current="page">Duplicate</a></nav>', 'esattamente un'],
  ])('requires page metadata, main skiplink and current navigation: %s', (before, after, error) => {
    const root = fixture();
    writeFileSync(join(root, 'index.html'), page().replace(before, after));
    expect(checkSite(root).join('\n')).toContain(error);
  });

  it('requires the current navigation link to point to this file, not just an existing page', () => {
    const root = fixture();
    writeFileSync(join(root, 'index.html'), page('', 'other.html'));
    writeFileSync(join(root, 'other.html'), page('', 'other.html'));
    expect(checkSite(root)).toEqual([
      'index.html: nav: aria-current="page" deve puntare al file corrente',
    ]);
  });

  it('reports missing or empty site directories rather than silently succeeding', () => {
    const root = fixture();
    expect(checkSite(join(root, 'missing')).join('\n')).toContain('site non leggibile');
    mkdirSync(join(root, 'empty'));
    expect(checkSite(join(root, 'empty'))).toEqual(['site: nessun file HTML']);
  });
});
