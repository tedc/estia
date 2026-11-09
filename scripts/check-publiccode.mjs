// Offline check of publiccode.yml against the rules of the standard (version 0.4, Italian
// extension 1.0) that do not need the network: mandatory keys, allowed values, lengths, local
// files. The official validator (publiccode-parser, docs/releasing.md) also checks the URLs and
// stays the reference: this script keeps the file from drifting between two runs of it.
// Values still marked TODO are warnings: they need the human (repository URL, contacts).
// Dependency-free on purpose: it reads the YAML subset the file uses (maps, lists, block
// scalars `>` and `>-`, quoted strings, comments).
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** Parses the YAML subset used by publiccode.yml. Throws on anything outside it. */
export function parseYamlSubset(text) {
  const lines = text.split('\n').map((raw, index) => ({ raw, number: index + 1 }));
  let at = 0;

  const indentOf = (raw) => raw.length - raw.trimStart().length;
  const isBlank = (raw) => raw.trim() === '' || raw.trimStart().startsWith('#');
  const skipBlank = () => {
    while (at < lines.length && isBlank(lines[at].raw)) at++;
  };
  const scalar = (value) => {
    const v = value.trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      return v.slice(1, -1);
    }
    if (v === 'true') return true;
    if (v === 'false') return false;
    return v;
  };

  function block(indent, style) {
    const parts = [];
    while (at < lines.length) {
      const { raw } = lines[at];
      if (raw.trim() !== '' && indentOf(raw) < indent) break;
      parts.push(raw.trim() === '' ? '' : raw.slice(indent));
      at++;
    }
    while (parts.length > 0 && parts[parts.length - 1] === '') parts.pop();
    // Folded style: lines join with spaces, an empty line becomes a newline.
    let out = '';
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] === '') out += '\n';
      else out += (out === '' || out.endsWith('\n') ? '' : ' ') + parts[i];
    }
    return style === '>-' ? out : `${out}\n`;
  }

  function value(rest, parentIndent) {
    const v = rest.trim();
    if (v === '>' || v === '>-') {
      skipBlankLinesOnly();
      const indent = at < lines.length ? indentOf(lines[at].raw) : parentIndent + 2;
      return block(indent, v);
    }
    if (v !== '') return scalar(v);
    skipBlank();
    if (at >= lines.length) return null;
    const next = lines[at].raw;
    const indent = indentOf(next);
    if (next.trimStart().startsWith('- ')) {
      return indent >= parentIndent ? list(indent) : null;
    }
    return indent > parentIndent ? map(indent) : null;
  }

  function skipBlankLinesOnly() {
    while (at < lines.length && lines[at].raw.trim() === '') at++;
  }

  function entry(content, indent, target, number) {
    const match = /^([A-Za-z][A-Za-z0-9_-]*):(?:\s+(.*))?$/.exec(content);
    if (!match) throw new Error(`riga ${number}: atteso «chiave: valore», trovato «${content}»`);
    const [, key, rest = ''] = match;
    if (key in target) throw new Error(`riga ${number}: chiave ripetuta «${key}»`);
    at++;
    target[key] = value(rest.replace(/\s+#.*$/, ''), indent);
  }

  function map(indent) {
    const out = {};
    for (skipBlank(); at < lines.length; skipBlank()) {
      const { raw, number } = lines[at];
      const current = indentOf(raw);
      if (current < indent) break;
      if (current > indent) throw new Error(`riga ${number}: rientro inatteso`);
      entry(raw.trim(), indent, out, number);
    }
    return out;
  }

  function list(indent) {
    const out = [];
    for (skipBlank(); at < lines.length; skipBlank()) {
      const { raw, number } = lines[at];
      if (indentOf(raw) !== indent || !raw.trimStart().startsWith('- ')) break;
      const content = raw.trim().slice(2);
      if (/^[A-Za-z][A-Za-z0-9_-]*:(\s|$)/.test(content)) {
        // A list of maps: the first key sits after the dash, the others two columns in.
        const item = {};
        entry(content, indent + 2, item, number);
        Object.assign(item, mapContinuation(indent + 2, item));
        out.push(item);
      } else {
        at++;
        out.push(scalar(content));
      }
    }
    return out;
  }

  function mapContinuation(indent, item) {
    for (skipBlank(); at < lines.length; skipBlank()) {
      const { raw, number } = lines[at];
      if (indentOf(raw) !== indent || raw.trimStart().startsWith('- ')) break;
      entry(raw.trim(), indent, item, number);
    }
    return item;
  }

  const root = map(0);
  skipBlank();
  if (at < lines.length) throw new Error(`riga ${lines[at].number}: contenuto non letto`);
  return root;
}

// https://yml.publiccode.tools/categories-list.html
const CATEGORIES = new Set(
  `accounting agile-project-management applicant-tracking application-development
  appointment-scheduling backup billing-and-invoicing blog budgeting business-intelligence
  business-process-management cad call-center-management cloud-management collaboration
  communications compliance-management contact-management content-management crm
  customer-service-and-support data-analytics data-collection data-visualization
  digital-asset-management digital-citizenship document-management donor-management e-commerce
  e-signature email-management email-marketing employee-management enterprise-project-management
  enterprise-social-networking erp event-management facility-management
  feedback-and-reviews-management financial-reporting fleet-management fund-accounting
  gamification geographic-information-systems grant-management graphic-design help-desk hr ide
  identity-management instant-messaging inventory-management it-asset-management it-development
  it-management it-security it-service-management knowledge-management
  learning-management-system marketing mind-mapping mobile-marketing mobile-payment
  network-management office online-booking online-community payment-gateway payroll
  predictive-analysis procurement productivity-suite project-collaboration project-management
  property-management real-estate-management remote-support resource-management sales-management
  seo service-desk-software social-media-management survey talent-management task-management
  taxes-management test-management time-management time-tracking translation video-conferencing
  video-editing visitor-management voip warehouse-management web-collaboration web-conferencing
  website-builder workflow-management`.split(/\s+/),
);
// https://yml.publiccode.tools/scope-list.html
const SCOPES = new Set(
  `agriculture culture defence education emergency-services employment energy environment
  finance-and-economic-development foreign-affairs government healthcare infrastructures
  justice-and-law local-authorities manufacturing research-and-development science-and-technology
  security-and-law-enforcement social-services sport-and-recreation tourism transportation
  welfare`.split(/\s+/),
);
const DEVELOPMENT_STATUS = new Set(['concept', 'development', 'beta', 'stable', 'obsolete']);
const SOFTWARE_TYPES = new Set([
  'standalone/mobile',
  'standalone/iot',
  'standalone/desktop',
  'standalone/web',
  'standalone/backend',
  'standalone/other',
  'addon',
  'library',
  'configurationFiles',
]);
const MAINTENANCE_TYPES = new Set(['internal', 'contract', 'community', 'none']);
const PLATFORMS_IT = ['spid', 'cie', 'anpr', 'pagopa', 'io'];

/** Returns { errors, warnings } for a parsed publiccode.yml. */
export function checkPubliccode(doc, { root = ROOT } = {}) {
  const errors = [];
  const warnings = [];
  const need = (cond, message) => {
    if (!cond) errors.push(message);
  };
  const isString = (v) => typeof v === 'string' && v.trim() !== '';
  const isUrl = (v) => isString(v) && /^https?:\/\/[^\s]+$/.test(v);
  const isList = (v) => Array.isArray(v) && v.length > 0;

  need(doc.publiccodeYmlVersion === '0.4', 'publiccodeYmlVersion deve essere "0.4" (tra apici)');
  need(isString(doc.name), 'name obbligatorio');
  need(isUrl(doc.url), 'url obbligatorio e deve essere un indirizzo http(s)');
  if (doc.logo !== undefined) {
    need(/\.(svg|png)$/.test(doc.logo), 'logo: SVG o PNG');
    if (!/^https?:/.test(doc.logo))
      need(existsSync(join(root, doc.logo)), `logo: ${doc.logo} non esiste`);
  }
  need(isList(doc.platforms), 'platforms: almeno una piattaforma');
  need(isList(doc.categories), 'categories: almeno una categoria');
  for (const c of doc.categories ?? [])
    need(CATEGORIES.has(c), `categories: «${c}» non è nella lista`);
  need(
    DEVELOPMENT_STATUS.has(doc.developmentStatus),
    `developmentStatus non valido: ${doc.developmentStatus}`,
  );
  need(SOFTWARE_TYPES.has(doc.softwareType), `softwareType non valido: ${doc.softwareType}`);
  for (const s of doc.intendedAudience?.scope ?? [])
    need(SCOPES.has(s), `intendedAudience.scope: «${s}» non è nella lista`);
  if (doc.releaseDate !== undefined)
    need(/^\d{4}-\d{2}-\d{2}$/.test(doc.releaseDate), 'releaseDate: AAAA-MM-GG');

  const descriptions = Object.entries(doc.description ?? {});
  need(descriptions.length > 0, 'description: almeno una lingua');
  for (const [lang, d] of descriptions) {
    const where = `description.${lang}`;
    need(isString(d.shortDescription), `${where}.shortDescription obbligatoria`);
    need((d.shortDescription ?? '').length <= 150, `${where}.shortDescription oltre 150 caratteri`);
    const long = (d.longDescription ?? '').length;
    need(
      long >= 150 && long <= 10000,
      `${where}.longDescription tra 150 e 10000 caratteri (ora ${long})`,
    );
    need(isList(d.features), `${where}.features: almeno una funzione`);
    for (const f of d.features ?? [])
      need(String(f).length <= 100, `${where}.features: «${f}» oltre 100 caratteri`);
    for (const key of ['documentation', 'apiDocumentation']) {
      if (d[key] !== undefined)
        need(isUrl(d[key]), `${where}.${key} deve essere un indirizzo http(s)`);
    }
    for (const s of d.screenshots ?? [])
      need(existsSync(join(root, s)), `${where}.screenshots: ${s} non esiste`);
  }

  need(isString(doc.legal?.license), 'legal.license obbligatoria (identificativo SPDX)');
  need(MAINTENANCE_TYPES.has(doc.maintenance?.type), 'maintenance.type non valido');
  if (doc.maintenance?.type === 'internal' || doc.maintenance?.type === 'community') {
    need(
      isList(doc.maintenance?.contacts),
      'maintenance.contacts obbligatori per internal e community',
    );
  }
  if (doc.maintenance?.type === 'contract') {
    need(isList(doc.maintenance?.contractors), 'maintenance.contractors obbligatori per contract');
  }
  for (const c of doc.maintenance?.contacts ?? [])
    need(isString(c.name), 'maintenance.contacts: name obbligatorio');
  need(
    typeof doc.localisation?.localisationReady === 'boolean',
    'localisation.localisationReady: true o false',
  );
  need(
    isList(doc.localisation?.availableLanguages),
    'localisation.availableLanguages: almeno una lingua',
  );

  if (doc.it !== undefined) {
    need(doc.it.countryExtensionVersion === '1.0', 'it.countryExtensionVersion deve essere "1.0"');
    for (const key of Object.keys(doc.it.piattaforme ?? {})) {
      need(PLATFORMS_IT.includes(key), `it.piattaforme: «${key}» sconosciuta`);
      need(typeof doc.it.piattaforme[key] === 'boolean', `it.piattaforme.${key}: true o false`);
    }
    if (doc.it.riuso?.codiceIPA !== undefined)
      need(isString(doc.it.riuso.codiceIPA), 'it.riuso.codiceIPA vuoto');
  }

  const visit = (v, path) => {
    if (typeof v === 'string' && /\bTODO\b/.test(v)) {
      warnings.push(`${path}: ancora TODO (serve l'umano)`);
    } else if (Array.isArray(v)) {
      for (const [i, x] of v.entries()) visit(x, `${path}[${i}]`);
    } else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) visit(x, path ? `${path}.${k}` : k);
    }
  };
  visit(doc, '');
  return { errors, warnings };
}

// Compared as paths, not URLs: a URL percent-encodes spaces and non-ASCII characters.
if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  let doc;
  try {
    doc = parseYamlSubset(readFileSync(join(ROOT, 'publiccode.yml'), 'utf8'));
  } catch (error) {
    console.error(`publiccode.yml non leggibile: ${error.message}`);
    process.exit(1);
  }
  const { errors, warnings } = checkPubliccode(doc);
  for (const w of warnings) console.warn(`avviso: ${w}`);
  if (errors.length > 0) {
    console.error(`publiccode.yml: ${errors.length} errori`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`publiccode.yml: conforme ai controlli locali (${warnings.length} avvisi)`);
}
