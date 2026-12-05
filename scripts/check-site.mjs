// Offline checks for the small, controlled HTML subset in site/_site/. Regexes are intentionally
// not an HTML validator: no DOM recovery, entity decoding or script/template interpretation.
// Keep markup simple (quoted attributes, no embedded HTML in scripts); use an HTML validator
// separately for syntax and a browser for accessibility. No network requests are made.
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite } from './build-site.mjs';

/** Returns diagnostic strings; root is the generated site directory (or a test fixture). */
export function checkSite(root) {
  const errors = [];
  const pages = new Map();
  let base;
  try {
    base = realpathSync(root);
    if (!statSync(base).isDirectory()) throw new Error('attesa una cartella');
  } catch (error) {
    return [`site non leggibile: ${error.message}`];
  }
  const inside = (path) => {
    const rel = relative(base, path);
    return !isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`);
  };
  const report = (file, message) => errors.push(`${relative(base, file)}: ${message}`);

  function collect(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      const file = resolve(directory, entry.name);
      // Do not follow directory symlinks (cycles or files outside the site).
      if (entry.isDirectory()) collect(file);
      else if (/\.html$/i.test(entry.name)) {
        if (!inside(realpathSync(file))) {
          report(file, 'file HTML fuori da site');
          continue;
        }
        if (!statSync(file).isFile()) {
          report(file, 'atteso un file HTML, non una directory');
          continue;
        }
        const html = readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
        const tags = [...html.matchAll(/<\/?([a-z][\w:-]*)\b([^<>]*?)>/gi)].map((match) => ({
          name: match[1].toLowerCase(),
          closing: match[0].startsWith('</'),
          attrs: attributes(match[2]),
          at: match.index,
        }));
        const ids = new Set();
        for (const tag of tags.filter((tag) => !tag.closing)) {
          if (tag.attrs.id === undefined) continue;
          if (ids.has(tag.attrs.id)) report(file, `id duplicato: ${tag.attrs.id}`);
          ids.add(tag.attrs.id);
        }
        pages.set(file, { html, tags, ids });
      }
    }
  }

  // Split before percent-decoding: encoded # and ? can be literal filename characters.
  function reference(file, raw) {
    const value = raw.trim();
    if (!value || value === '#' || /\b(?:TODO|fake|placeholder)\b/i.test(value)) {
      report(file, `link/asset placeholder: ${raw}`);
      return null;
    }
    if (/^(?:https:\/\/|mailto:)/i.test(value)) return null;
    try {
      const hash = value.indexOf('#');
      const fragment = hash < 0 ? null : decodeURIComponent(value.slice(hash + 1));
      const path = decodeURIComponent((hash < 0 ? value : value.slice(0, hash)).split('?')[0]);
      if (/^[a-z][\w+.-]*:/i.test(path) || path.startsWith('/') || /[\\\0]/.test(path)) {
        report(file, `link/asset deve essere relativo: ${raw}`);
        return null;
      }
      const target = path ? resolve(dirname(file), path) : file;
      if (!inside(target)) {
        report(file, `percorso fuori da site: ${raw}`);
        return null;
      }
      if (!inside(realpathSync(target))) {
        report(file, `percorso fuori da site (symlink): ${raw}`);
        return null;
      }
      if (!statSync(target).isFile()) {
        report(file, `atteso un file, non una directory: ${raw}`);
        return null;
      }
      if (fragment !== null && !pages.get(target)?.ids.has(fragment)) {
        report(file, `ancora inesistente: ${raw}`);
      }
      return { target, fragment };
    } catch (error) {
      report(file, `link/asset non risolvibile: ${raw} (${error.message})`);
      return null;
    }
  }

  try {
    collect(base);
  } catch (error) {
    errors.push(`site non leggibile: ${error.message}`);
  }
  if (pages.size === 0) errors.push('site: nessun file HTML');
  for (const [file, { html, tags }] of pages) {
    const opening = tags.filter((tag) => !tag.closing);
    const need = (condition, message) => {
      if (!condition) report(file, message);
    };
    need(opening.find((tag) => tag.name === 'html')?.attrs.lang === 'it', 'lang="it" richiesto');
    need(/<title\b[^>]*>\s*[^<\s][\s\S]*?<\/title\s*>/i.test(html), 'title non vuoto richiesto');
    need(
      opening.some(
        (tag) =>
          tag.name === 'meta' &&
          tag.attrs.name?.toLowerCase() === 'description' &&
          tag.attrs.content?.trim(),
      ),
      'meta description non vuota richiesta',
    );
    need(opening.filter((tag) => tag.name === 'h1').length === 1, 'richiesto un solo h1');
    const mains = opening.filter((tag) => tag.name === 'main');
    const refs = new Map();
    for (const tag of opening) {
      for (const attr of ['href', 'src']) {
        if (tag.attrs[attr] !== undefined) {
          const ref = reference(file, tag.attrs[attr]);
          if (attr === 'href') refs.set(tag, ref);
        }
      }
    }
    need(
      mains.length === 1 &&
        opening.some((tag) => {
          const ref = refs.get(tag);
          return (
            tag.name === 'a' &&
            tag.at < mains[0].at &&
            ref?.target === file &&
            ref.fragment &&
            ref.fragment === mains[0].attrs.id
          );
        }),
      'skiplink prima del contenuto verso un main con id richiesto',
    );
    let navDepth = 0;
    const current = [];
    for (const tag of tags) {
      if (tag.name === 'nav') navDepth += tag.closing ? -1 : 1;
      if (!tag.closing && navDepth > 0 && tag.attrs['aria-current'] === 'page') current.push(tag);
    }
    need(current.length === 1, 'nav: richiesto esattamente un aria-current="page"');
    for (const tag of current) {
      need(
        tag.name === 'a' && refs.get(tag)?.target === file,
        'nav: aria-current="page" deve puntare al file corrente',
      );
    }
  }
  return errors;
}

function attributes(text) {
  const attrs = {};
  for (const match of text.matchAll(
    /([^\s=/'"<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g,
  )) {
    attrs[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return attrs;
}

if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  try {
    const errors = checkSite(buildSite());
    if (errors.length > 0) {
      console.error(`site: ${errors.length} errori`);
      for (const error of errors) console.error(`  - ${error}`);
      process.exitCode = 1;
    } else {
      console.log('site: tutti i file HTML conformi ai controlli locali, link e asset risolti');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
