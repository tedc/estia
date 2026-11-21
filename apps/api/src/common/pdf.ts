import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';

/**
 * The PDFs of the register are tagged (PDF/UA-1, A11Y-15): a structure tree in reading order
 * (headings, paragraphs, tables with `TH`/`TD`, figures with their alternative text), the language
 * `it-IT`, the title shown in place of the file name, and Noto Sans embedded, so a name like
 * «Ștefan Łukasz Đặng» prints as written and is real text for a screen reader or a search.
 */

const fonts = createRequire(__filename);
/** Noto Sans (SIL Open Font License 1.1): Latin, extended Latin and Vietnamese. */
export const FONT_FILES = {
  regular: fonts.resolve('@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf'),
  bold: fonts.resolve('@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf'),
} as const;
const FONT_BYTES = new Map<string, Buffer>();
function fontBytes(path: string): Buffer {
  let bytes = FONT_BYTES.get(path);
  if (!bytes) {
    bytes = readFileSync(path);
    FONT_BYTES.set(path, bytes);
  }
  return bytes;
}

/** A4 portrait, in PDF points. */
export const A4: [number, number] = [595.28, 841.89];

export type Struct = PDFKit.PDFStructureElement;
export type FontName = 'regular' | 'bold';

export interface TextStyle {
  font?: FontName;
  size?: number;
  /** Grey, for labels and notes: still 7:1 on white. */
  muted?: boolean;
  align?: 'left' | 'center' | 'right';
  /** Extra space between the lines of a paragraph. */
  lineGap?: number;
}

/** Structure attributes of an element (PDF 1.7, 14.8.5): `Scope` of a table header. */
interface StructOptions {
  alt?: string;
  lang?: string;
  title?: string;
  scope?: 'Row' | 'Column' | 'Both';
  /** The box of a figure on the page: left, top, right, bottom, from the top-left corner. */
  bbox?: [number, number, number, number];
}

const PDFUA_ID = `
        <rdf:Description xmlns:pdfuaid="http://www.aiim.org/pdfua/ns/id/" rdf:about="">
            <pdfuaid:part>1</pdfuaid:part>
        </rdf:Description>
        `;

const INK = '#000000';
const MUTED = '#4d4d4d';
const RULE = '#999999';

/**
 * A tagged PDF being written. Every mark on a page is either the content of a structure element
 * (`text`, `block`) or an artifact (`rule`, `artifact`): PDF/UA forbids content that is neither.
 * Elements are added in reading order, whatever the place on the page: a two-column section is
 * read column by column.
 */
export class TaggedPdf {
  readonly doc: PDFKit.PDFDocument;
  /** The `Document` element, root of the structure tree. */
  readonly root: Struct;
  private readonly bytes: Promise<Uint8Array>;

  constructor(options: {
    title: string;
    /** The date of the file: a fixed date gives the same bytes for the same content. */
    date?: Date;
    margins?: { top: number; bottom: number; left: number; right: number };
  }) {
    const date = options.date ?? new Date();
    this.doc = new PDFDocument({
      size: A4,
      margins: options.margins ?? { top: 48, bottom: 40, left: 56, right: 56 },
      pdfVersion: '1.7',
      tagged: true,
      // No `subset: 'PDF/UA'`: PDFKit then writes a CIDSet for each font that does not list the
      // composite glyphs of the subset (veraPDF, PDF/UA-1 rule 7.21.4.2), and a CIDSet is optional.
      // The PDF/UA identification goes in the XMP metadata in `finish()`.
      lang: 'it-IT',
      displayTitle: true,
      info: {
        Title: options.title,
        Producer: 'Registro elettronico',
        Creator: 'Registro elettronico',
        CreationDate: date,
        ModDate: date,
      },
      // The default font too is the embedded one: no Helvetica in the file.
      font: FONT_FILES.regular,
    });
    this.doc.registerFont('regular', fontBytes(FONT_FILES.regular));
    this.doc.registerFont('bold', fontBytes(FONT_FILES.bold));
    const chunks: Buffer[] = [];
    this.bytes = new Promise((resolve, reject) => {
      this.doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      this.doc.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
      this.doc.on('error', reject);
    });
    this.root = this.doc.struct('Document');
    this.doc.addStructure(this.root);
  }

  get page(): PDFKit.PDFPage {
    return this.doc.page;
  }

  /** The lowest y where content still fits on the page. */
  get bottom(): number {
    return this.doc.page.height - this.doc.page.margins.bottom;
  }

  /** A container element (`Sect`, `Table`, `TR`, `L`, `Div`): `fill` adds its children. */
  group(parent: Struct, type: string, fill: (el: Struct) => void, options: StructOptions = {}) {
    const el = this.doc.struct(type, options as PDFKit.Mixins.StructureElementOptions);
    parent.add(el);
    fill(el);
    el.end();
    return el;
  }

  /** An element whose content is what `draw` paints (a figure, a cell made of several runs). */
  block(parent: Struct, type: string, draw: () => void, options: StructOptions = {}) {
    parent.add(this.doc.struct(type, options as PDFKit.Mixins.StructureElementOptions, draw));
  }

  /**
   * Text as an element (`P`, `H1`, `TD`…), wrapped within `width`, top-left corner at (x, y);
   * without x and y it follows the previous text. Returns the y under the last line.
   */
  text(
    parent: Struct,
    type: string,
    value: string,
    at: { x?: number; y?: number; width?: number } = {},
    style: TextStyle = {},
    options: StructOptions = {},
  ): number {
    this.block(parent, type, () => this.paint(value, at, style), options);
    return this.doc.y;
  }

  /** Paints text inside the element being drawn (several runs of one cell, a label and value). */
  paint(value: string, at: { x?: number; y?: number; width?: number } = {}, style: TextStyle = {}) {
    const doc = this.doc;
    const x = at.x ?? doc.page.margins.left;
    const width = at.width ?? doc.page.width - doc.page.margins.right - x;
    doc
      .font(style.font ?? 'regular')
      .fontSize(style.size ?? 10)
      .fillColor(style.muted ? MUTED : INK);
    const options = { width, align: style.align ?? 'left', lineGap: style.lineGap ?? 0 };
    if (at.y === undefined) doc.text(value.normalize('NFC'), x, doc.y, options);
    else doc.text(value.normalize('NFC'), x, at.y, options);
  }

  /** The height `value` takes wrapped within `width`. */
  heightOf(value: string, width: number, style: TextStyle = {}): number {
    this.doc.font(style.font ?? 'regular').fontSize(style.size ?? 10);
    return this.doc.heightOfString(value.normalize('NFC'), { width, lineGap: style.lineGap ?? 0 });
  }

  /** Decoration, not content: a reader skips it. */
  artifact(draw: () => void, type: 'Layout' | 'Pagination' = 'Layout') {
    this.doc.markContent('Artifact', { type });
    draw();
    this.doc.endMarkedContent();
  }

  /** A horizontal rule between the margins, as an artifact. */
  rule(
    y: number,
    from = this.doc.page.margins.left,
    to = this.doc.page.width - this.doc.page.margins.right,
  ) {
    this.artifact(() => {
      this.doc.moveTo(from, y).lineTo(to, y).lineWidth(0.5).strokeColor(RULE).stroke();
    });
  }

  /** A new page when less than `height` is left on this one. */
  ensure(height: number) {
    if (this.doc.y + height > this.bottom) this.doc.addPage();
  }

  /**
   * A table: a header row of `TH` with scope Column and rows whose first cell is a `TH` with
   * scope Row when `rowHeaders`. Columns at fixed x; returns the y under the last row.
   */
  table(
    parent: Struct,
    spec: {
      y: number;
      columns: { header: string; x: number; width: number }[];
      rows: string[][];
      rowHeaders?: boolean;
      size?: number;
      rowGap?: number;
    },
  ): number {
    const size = spec.size ?? 11;
    const gap = spec.rowGap ?? 2;
    let y = spec.y;
    const headers = spec.columns.map((c) => c.header);
    const heightOf = (cells: string[], header: boolean) =>
      Math.max(
        ...cells.map((cell, i) => {
          const col = spec.columns[i];
          return col
            ? this.heightOf(cell, col.width, { font: header ? 'bold' : 'regular', size })
            : 0;
        }),
      );
    this.group(parent, 'Table', (table) => {
      const row = (cells: string[], header: boolean) => {
        // A row that does not fit goes whole to a new page, under the header row painted again
        // as a pagination artifact: the tree keeps one header row, a reader reads it once.
        if (!header && y + heightOf(cells, false) > this.bottom) {
          this.doc.addPage();
          y = this.doc.page.margins.top;
          this.artifact(() => {
            for (const [i, col] of spec.columns.entries())
              this.paint(
                headers[i] ?? '',
                { x: col.x, y, width: col.width },
                { font: 'bold', size },
              );
          }, 'Pagination');
          y += heightOf(headers, true) + gap;
          this.rule(y);
          y += 4;
        }
        let bottom = y;
        this.group(table, 'TR', (tr) => {
          cells.forEach((cell, i) => {
            const col = spec.columns[i];
            if (!col) return;
            const th = header || (spec.rowHeaders === true && i === 0);
            const end = this.text(
              tr,
              th ? 'TH' : 'TD',
              cell,
              { x: col.x, y, width: col.width },
              { font: header ? 'bold' : 'regular', size },
              th ? { scope: header ? 'Column' : 'Row' } : {},
            );
            bottom = Math.max(bottom, end);
          });
        });
        y = bottom + gap;
      };
      // The header row and at least the first row on the same page.
      const first = spec.rows[0];
      if (
        y + heightOf(headers, true) + gap + 4 + (first ? heightOf(first, false) : 0) >
        this.bottom
      ) {
        this.doc.addPage();
        y = this.doc.page.margins.top;
      }
      row(headers, true);
      this.rule(y);
      y += 4;
      for (const cells of spec.rows) row(cells, false);
    });
    return y;
  }

  /** The finished file. */
  finish(): Promise<Uint8Array> {
    // PDF/UA-1 identification (ISO 14289-1, 5): `pdfuaid:part` in the XMP metadata.
    this.doc.appendXML(PDFUA_ID);
    this.doc.end();
    return this.bytes;
  }
}

/** A date `YYYY-MM-DD` as `DD/MM/YYYY`. */
export const italianDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** An instant as date and time in Italy. */
export function italianInstant(iso: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** Cents as euro, Italian style: `1.250,00 €`. */
export function euroText(cents: number): string {
  const [whole = '0', decimals = '00'] = (cents / 100).toFixed(2).split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decimals} €`;
}
