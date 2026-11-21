import { inflateSync } from 'node:zlib';
import { expect } from 'vitest';

/**
 * A small reader of the PDFs the API writes, for the tests of A11Y-15: it checks the marks of
 * PDF/UA-1 a validator like veraPDF starts from, and extracts the text through the fonts'
 * ToUnicode maps and the structure tree, the way a screen reader or a search does. It reads what
 * PDFKit writes (objects in clear, streams with FlateDecode), not every PDF.
 */

interface PdfObject {
  dict: string;
  stream: Buffer | null;
}

/** A leaf of the structure tree in reading order: its type and the text it marks. */
export interface StructLeaf {
  type: string;
  text: string;
}

export interface PdfReport {
  /** The catalog has a structure tree and declares it is tagged. */
  structTreeRoot: boolean;
  marked: boolean;
  lang: string | null;
  displayDocTitle: boolean;
  /** `dc:title` in the XMP metadata. */
  title: string | null;
  /** `pdfuaid:part` in the XMP metadata. */
  pdfUaPart: string | null;
  /** The structure types, depth first from the root, in reading order (`Document`, `H1`…). */
  structTypes: string[];
  /** The elements that mark content, in reading order, with their text. */
  reading: StructLeaf[];
  /** The `Scope` of every `TH`, in reading order. */
  headerScopes: string[];
  /** The `Alt` of every `Figure` (null when missing). */
  figureAlts: (string | null)[];
  /** Every font is embedded (a font program in its descriptor), and none is a standard Type 1. */
  fontsEmbedded: boolean;
  fontNames: string[];
  /**
   * A font descriptor has a CIDSet: optional, and the one PDFKit writes misses the composite
   * glyphs of the subset, which veraPDF rejects (PDF/UA-1, 7.21.4.2). Must be false.
   */
  cidSet: boolean;
  pageCount: number;
  /** The text of every page in content order, one line per text run. */
  text: string;
  /** Text or paths outside both a structure element and an artifact (must be zero). */
  untaggedOperators: number;
}

function parse(bytes: Uint8Array): Map<number, PdfObject> {
  const raw = Buffer.from(bytes).toString('latin1');
  const objects = new Map<number, PdfObject>();
  const re = /(\d+) 0 obj\s*([\s\S]*?)endobj/g;
  for (let m = re.exec(raw); m; m = re.exec(raw)) {
    const body = m[2] ?? '';
    const at = body.search(/stream\r?\n/);
    if (at < 0) {
      objects.set(Number(m[1]), { dict: body, stream: null });
      continue;
    }
    const dict = body.slice(0, at);
    const start = at + (body[at + 6] === '\r' ? 8 : 7);
    const end = body.lastIndexOf('endstream');
    let data = Buffer.from(body.slice(start, end).replace(/\r?\n$/, ''), 'latin1');
    if (/\/FlateDecode/.test(dict)) data = inflateSync(data);
    objects.set(Number(m[1]), { dict, stream: data });
  }
  return objects;
}

const refOf = (dict: string, key: string): number | null => {
  const m = new RegExp(`/${key}\\s+(\\d+) 0 R`).exec(dict);
  return m ? Number(m[1]) : null;
};

/** A PDF literal or hex string: PDFDocEncoding or UTF-16BE with its byte order mark. */
function pdfString(token: string): string {
  let bytes: Buffer;
  if (token.startsWith('<')) bytes = Buffer.from(token.slice(1, -1).replace(/\s/g, ''), 'hex');
  else {
    const inner = token
      .slice(1, -1)
      .replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, e: string) =>
        /[0-7]/.test(e)
          ? String.fromCharCode(parseInt(e, 8))
          : ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[e] ?? e),
      );
    bytes = Buffer.from(inner, 'latin1');
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < bytes.length; i += 2) out += String.fromCharCode(bytes.readUInt16BE(i));
    return out;
  }
  return bytes.toString('latin1');
}

/** UTF-16BE hex, spaces allowed (a ligature maps to several characters: `<0066 0069>`). */
function utf16(hex: string): string {
  const h = hex.replace(/\s/g, '');
  let out = '';
  for (let i = 0; i + 3 < h.length; i += 4)
    out += String.fromCharCode(parseInt(h.slice(i, i + 4), 16));
  return out;
}

/** The glyph-to-text map of a ToUnicode CMap (bfchar and bfrange). */
function toUnicode(cmap: string): Map<number, string> {
  const map = new Map<number, string>();
  for (const block of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const m of (block[1] ?? '').matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F\s]+)>/g))
      map.set(parseInt(m[1] ?? '0', 16), utf16(m[2] ?? ''));
  for (const block of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    const ranges = (block[1] ?? '').matchAll(
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(\[[^\]]*\]|<[0-9a-fA-F]+>)/g,
    );
    for (const m of ranges) {
      const from = parseInt(m[1] ?? '0', 16);
      const to = parseInt(m[2] ?? '0', 16);
      const target = m[3] ?? '';
      if (target.startsWith('[')) {
        const values = [...target.matchAll(/<([0-9a-fA-F\s]+)>/g)].map((v) => utf16(v[1] ?? ''));
        for (const [i, v] of values.entries()) map.set(from + i, v);
      } else {
        const base = parseInt(target.slice(1, -1), 16);
        for (let c = from; c <= to; c++) map.set(c, String.fromCharCode(base + c - from));
      }
    }
  }
  return map;
}

const xmlText = (s: string | undefined): string | null =>
  s === undefined
    ? null
    : s
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, '&');

const TOKENS =
  /\/\w+\s+[\d.]+\s+Tf|\[[^\]]*\]\s*TJ|<[0-9a-fA-F]*>\s*Tj|\/\w+\s*(?:<<[\s\S]*?>>)?\s*BDC|\/\w+\s+BMC|\bEMC\b|\b(?:re|l|f|S)\b/g;

/** Reads a PDF written by the API and reports its accessibility marks and its text. */
export function inspectPdf(bytes: Uint8Array): PdfReport {
  const objects = parse(bytes);
  const all = [...objects.values()];
  const catalog = all.find((o) => /\/Type\s*\/Catalog/.test(o.dict))?.dict ?? '';
  const markInfoRef = refOf(catalog, 'MarkInfo');
  const markInfo = markInfoRef ? (objects.get(markInfoRef)?.dict ?? '') : catalog;
  const prefsRef = refOf(catalog, 'ViewerPreferences');
  const prefs = prefsRef ? (objects.get(prefsRef)?.dict ?? '') : catalog;
  const lang = /\/Lang\s*(\([^)]*\)|<[0-9a-fA-F]*>)/.exec(catalog)?.[1];
  const metaRef = refOf(catalog, 'Metadata');
  const xmp = metaRef ? (objects.get(metaRef)?.stream?.toString('utf8') ?? '') : '';

  const fonts = all.filter((o) => /\/Type\s*\/Font\b/.test(o.dict));
  const fontNames = fonts.map((o) => /\/BaseFont\s*\/([^\s/]+)/.exec(o.dict)?.[1] ?? '');
  const descriptors = all.filter((o) => /\/Type\s*\/FontDescriptor/.test(o.dict));
  const fontsEmbedded =
    fonts.length > 0 &&
    !fonts.some((o) => /\/Subtype\s*\/Type1\b/.test(o.dict)) &&
    descriptors.length > 0 &&
    descriptors.every((o) => /\/FontFile[23]?\s+\d+ 0 R/.test(o.dict));

  // The text: page by page, the content stream with the fonts of its resources; the text of each
  // marked-content sequence is kept under its page and MCID for the structure tree.
  const pageNumbers = [...objects].filter(([, o]) => /\/Type\s*\/Page\b/.test(o.dict));
  const lines: string[] = [];
  const marked = new Map<string, string>();
  let untaggedOperators = 0;
  for (const [pageNumber, page] of pageNumbers) {
    const resRef = refOf(page.dict, 'Resources');
    const resources = resRef ? (objects.get(resRef)?.dict ?? '') : page.dict;
    const fontDict = /\/Font\s*<<([\s\S]*?)>>/.exec(resources)?.[1] ?? '';
    const maps = new Map<string, Map<number, string>>();
    for (const m of fontDict.matchAll(/\/(\w+)\s+(\d+) 0 R/g)) {
      const font = objects.get(Number(m[2]))?.dict ?? '';
      const cmapRef = refOf(font, 'ToUnicode');
      const cmap = cmapRef ? (objects.get(cmapRef)?.stream?.toString('latin1') ?? '') : '';
      maps.set(m[1] ?? '', toUnicode(cmap));
    }
    const contentRef = refOf(page.dict, 'Contents');
    const content = contentRef ? (objects.get(contentRef)?.stream?.toString('latin1') ?? '') : '';
    let current = new Map<number, string>();
    const stack: (number | null)[] = [];
    // Artifacts open on the stack: their text is decoration (a header row repeated on a new page),
    // skipped by a screen reader, so it is not part of `text`.
    const artifacts: boolean[] = [];
    for (const token of content.match(TOKENS) ?? []) {
      if (/B[DM]C$/.test(token)) {
        const mcid = /\/MCID\s+(\d+)/.exec(token)?.[1];
        stack.push(mcid === undefined ? null : Number(mcid));
        artifacts.push(token.startsWith('/Artifact'));
      } else if (token === 'EMC') {
        stack.pop();
        artifacts.pop();
      } else if (/Tf$/.test(token))
        current = maps.get(/\/(\w+)/.exec(token)?.[1] ?? '') ?? new Map();
      else if (/T[jJ]$/.test(token)) {
        if (stack.length === 0) untaggedOperators++;
        let line = '';
        for (const hex of token.matchAll(/<([0-9a-fA-F]*)>/g)) {
          const h = hex[1] ?? '';
          for (let i = 0; i + 3 < h.length; i += 4)
            line += current.get(parseInt(h.slice(i, i + 4), 16)) ?? '�';
        }
        if (!artifacts.includes(true)) lines.push(line);
        const mcid = [...stack].reverse().find((v) => v !== null);
        if (mcid !== undefined && mcid !== null) {
          const key = `${pageNumber}:${mcid}`;
          marked.set(key, marked.has(key) ? `${marked.get(key)} ${line}` : line);
        }
      } else if (stack.length === 0) untaggedOperators++;
    }
  }

  // The structure tree, depth first from the root: the reading order.
  const structTypes: string[] = [];
  const reading: StructLeaf[] = [];
  const headerScopes: string[] = [];
  const figureAlts: (string | null)[] = [];
  const visit = (n: number, depth: number) => {
    const dict = objects.get(n)?.dict ?? '';
    if (depth > 50) return;
    const type = /\/S\s*\/(\w+)/.exec(dict)?.[1] ?? '';
    structTypes.push(type);
    if (type === 'TH') headerScopes.push(/\/Scope\s*\/(\w+)/.exec(dict)?.[1] ?? '');
    if (type === 'Figure') {
      const alt = /\/Alt\s*(\((?:\\.|[^\\)])*\)|<[0-9a-fA-F]*>)/.exec(dict)?.[1];
      figureAlts.push(alt ? pdfString(alt) : null);
    }
    // The element's own page, not the page of a marked-content reference inside `K`.
    const page = refOf(dict.replace(/\/K\s*\[[\s\S]*?\]/, ''), 'Pg');
    const kids =
      /\/K\s*\[([\s\S]*?)\]/.exec(dict)?.[1] ?? /\/K\s+(\d+(?: 0 R)?)/.exec(dict)?.[1] ?? '';
    const texts: string[] = [];
    for (const k of kids.matchAll(/<<([\s\S]*?)>>|(\d+) 0 R|(\d+)/g)) {
      if (k[1] !== undefined) {
        const mcr = k[1];
        texts.push(marked.get(`${refOf(mcr, 'Pg')}:${/\/MCID\s+(\d+)/.exec(mcr)?.[1]}`) ?? '');
      } else if (k[2] !== undefined) visit(Number(k[2]), depth + 1);
      else if (k[3] !== undefined) texts.push(marked.get(`${page}:${k[3]}`) ?? '');
    }
    if (texts.length > 0) reading.push({ type, text: texts.join(' ') });
  };
  const rootRef = refOf(catalog, 'StructTreeRoot');
  const rootDict = rootRef ? (objects.get(rootRef)?.dict ?? '') : '';
  for (const k of (/\/K\s*\[([\s\S]*?)\]/.exec(rootDict)?.[1] ?? '').matchAll(/(\d+) 0 R/g))
    visit(Number(k[1]), 0);

  return {
    structTreeRoot: rootRef !== null,
    marked: /\/Marked\s+true/.test(markInfo),
    lang: lang ? pdfString(lang) : null,
    displayDocTitle: /\/DisplayDocTitle\s+true/.test(prefs),
    title: xmlText(/<dc:title>[\s\S]*?<rdf:li[^>]*>([\s\S]*?)<\/rdf:li>/.exec(xmp)?.[1]),
    pdfUaPart: /<pdfuaid:part>(\d+)<\/pdfuaid:part>/.exec(xmp)?.[1] ?? null,
    structTypes,
    reading,
    headerScopes,
    figureAlts,
    fontsEmbedded,
    fontNames,
    cidSet: descriptors.some((o) => /\/CIDSet\b/.test(o.dict)),
    pageCount: pageNumbers.length,
    text: lines.join('\n'),
    untaggedOperators,
  };
}

/** The leaves of `report` read in order, one per line: what a screen reader goes through. */
export const readAloud = (report: PdfReport) => report.reading.map((l) => l.text).join('\n');

/** The marks every PDF of the register must have (PDF/UA-1, EN 301 549 10.1.3.1 and 10.2.4.2). */
export function expectAccessiblePdf(bytes: Uint8Array, title: string): PdfReport {
  const report = inspectPdf(bytes);
  expect(report.structTreeRoot, 'structure tree').toBe(true);
  expect(report.marked, 'MarkInfo Marked').toBe(true);
  expect(report.lang, 'language').toBe('it-IT');
  expect(report.displayDocTitle, 'DisplayDocTitle').toBe(true);
  expect(report.title, 'title').toBe(title);
  expect(report.pdfUaPart, 'pdfuaid:part').toBe('1');
  expect(report.fontsEmbedded, `embedded fonts: ${report.fontNames.join(', ')}`).toBe(true);
  expect(report.cidSet, 'CIDSet in a font descriptor').toBe(false);
  expect(report.untaggedOperators, 'content neither tagged nor artifact').toBe(0);
  expect(report.text, 'glyphs without text').not.toContain('�');
  expect(report.structTypes[0], 'root element').toBe('Document');
  expect(report.structTypes, 'a heading').toContain('H1');
  // Every piece of text on the pages belongs to an element of the tree, none is lost.
  const letters = (t: string) => [...t.replace(/\s+/g, '')].sort().join('');
  expect(letters(readAloud(report)), 'text outside the tree').toBe(letters(report.text));
  return report;
}
