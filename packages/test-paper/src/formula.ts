/**
 * Formulas in a small LaTeX, the one teachers already type (`\frac{1}{x}`, `x^2`, `\sqrt{2}`):
 * read into a tree the tool draws as MathML, which browsers print and screen readers read. The
 * visual editor of the tool writes the same text with its buttons. Never throws: a formula that
 * cannot be read says where.
 */

export type FormulaNode =
  | { t: 'row'; items: FormulaNode[] }
  | { t: 'num'; v: string }
  | { t: 'id'; v: string }
  | { t: 'op'; v: string }
  | { t: 'text'; v: string }
  | { t: 'frac'; num: FormulaNode; den: FormulaNode }
  | { t: 'sqrt'; body: FormulaNode; index: FormulaNode | null }
  | { t: 'script'; base: FormulaNode; sub: FormulaNode | null; sup: FormulaNode | null };

export type FormulaResult =
  | { ok: true; node: FormulaNode }
  | { ok: false; message: string; at: number };

/** Letters and symbols by their LaTeX name. */
const SYMBOLS: Record<string, { t: 'id' | 'op'; v: string }> = {
  alpha: { t: 'id', v: 'α' },
  beta: { t: 'id', v: 'β' },
  gamma: { t: 'id', v: 'γ' },
  delta: { t: 'id', v: 'δ' },
  epsilon: { t: 'id', v: 'ε' },
  theta: { t: 'id', v: 'θ' },
  lambda: { t: 'id', v: 'λ' },
  mu: { t: 'id', v: 'μ' },
  pi: { t: 'id', v: 'π' },
  rho: { t: 'id', v: 'ρ' },
  sigma: { t: 'id', v: 'σ' },
  tau: { t: 'id', v: 'τ' },
  phi: { t: 'id', v: 'φ' },
  omega: { t: 'id', v: 'ω' },
  Delta: { t: 'id', v: 'Δ' },
  Sigma: { t: 'id', v: 'Σ' },
  Omega: { t: 'id', v: 'Ω' },
  infty: { t: 'id', v: '∞' },
  circ: { t: 'op', v: '°' },
  cdot: { t: 'op', v: '·' },
  times: { t: 'op', v: '×' },
  div: { t: 'op', v: '÷' },
  pm: { t: 'op', v: '±' },
  le: { t: 'op', v: '≤' },
  leq: { t: 'op', v: '≤' },
  ge: { t: 'op', v: '≥' },
  geq: { t: 'op', v: '≥' },
  ne: { t: 'op', v: '≠' },
  neq: { t: 'op', v: '≠' },
  approx: { t: 'op', v: '≈' },
  to: { t: 'op', v: '→' },
  rightarrow: { t: 'op', v: '→' },
  Rightarrow: { t: 'op', v: '⇒' },
  in: { t: 'op', v: '∈' },
  sum: { t: 'op', v: '∑' },
  int: { t: 'op', v: '∫' },
  ldots: { t: 'op', v: '…' },
};

/** Function names drawn upright: `\sin x`. */
const FUNCTIONS = new Set(['sin', 'cos', 'tan', 'log', 'ln', 'lim', 'max', 'min', 'exp']);

/** The names the editor offers, with what they look like: the palette of the visual editor. */
export const FORMULA_SYMBOLS: readonly { name: string; shows: string }[] = Object.entries(SYMBOLS)
  .filter(([name], i, all) => all.findIndex(([, s]) => s.v === SYMBOLS[name]?.v) === i)
  .map(([name, s]) => ({ name, shows: s.v }));

class Reader {
  i = 0;
  constructor(readonly src: string) {}
  peek(): string | undefined {
    return this.src[this.i];
  }
  skipSpaces(): void {
    while (this.peek() === ' ') this.i++;
  }
}

class FormulaError extends Error {
  constructor(
    message: string,
    readonly at: number,
  ) {
    super(message);
  }
}

function row(items: FormulaNode[]): FormulaNode {
  return items.length === 1 && items[0] ? items[0] : { t: 'row', items };
}

function readRow(r: Reader, until: string | null): FormulaNode {
  const items: FormulaNode[] = [];
  for (;;) {
    r.skipSpaces();
    const c = r.peek();
    if (c === undefined) {
      if (until) throw new FormulaError(`Manca «${until}».`, r.i);
      break;
    }
    if (c === until) {
      r.i++;
      break;
    }
    if (c === '}' || c === ']') throw new FormulaError(`«${c}» senza la sua apertura.`, r.i);
    items.push(readScripted(r));
  }
  return row(items);
}

function readScripted(r: Reader): FormulaNode {
  const base = readPrimary(r);
  let sub: FormulaNode | null = null;
  let sup: FormulaNode | null = null;
  for (;;) {
    r.skipSpaces();
    const c = r.peek();
    if (c !== '^' && c !== '_') break;
    r.i++;
    const group = readGroup(r);
    if (c === '^') {
      if (sup) throw new FormulaError('Due esponenti di fila: usa le graffe.', r.i);
      sup = group;
    } else {
      if (sub) throw new FormulaError('Due pedici di fila: usa le graffe.', r.i);
      sub = group;
    }
  }
  return sub || sup ? { t: 'script', base, sub, sup } : base;
}

/** `{…}` or a single thing: `x^2`, `x^{10}`. */
function readGroup(r: Reader): FormulaNode {
  r.skipSpaces();
  const c = r.peek();
  if (c === undefined) throw new FormulaError('Manca quello che segue.', r.i);
  if (c === '{') {
    r.i++;
    return readRow(r, '}');
  }
  // A single digit, not a whole number: `x^23` is x² followed by 3, as in LaTeX.
  if (/\d/.test(c)) {
    r.i++;
    return { t: 'num', v: c };
  }
  return readPrimary(r);
}

function readPrimary(r: Reader): FormulaNode {
  r.skipSpaces();
  const start = r.i;
  const c = r.peek();
  if (c === undefined) throw new FormulaError('Formula interrotta.', r.i);
  if (c === '{') {
    r.i++;
    return readRow(r, '}');
  }
  if (c === '\\') {
    r.i++;
    let name = '';
    while (/[a-zA-Z]/.test(r.peek() ?? '')) name += r.src[r.i++];
    if (!name) {
      const escaped = r.src[r.i++];
      if (escaped && '{}$%\\,; '.includes(escaped))
        return escaped === ',' || escaped === ';' || escaped === ' '
          ? { t: 'op', v: ' ' }
          : { t: 'op', v: escaped };
      throw new FormulaError('«\\» da solo: scrivi un comando come \\frac.', start);
    }
    if (name === 'frac') return { t: 'frac', num: readGroup(r), den: readGroup(r) };
    if (name === 'sqrt') {
      r.skipSpaces();
      let index: FormulaNode | null = null;
      if (r.peek() === '[') {
        r.i++;
        index = readRow(r, ']');
      }
      return { t: 'sqrt', body: readGroup(r), index };
    }
    if (name === 'text') {
      r.skipSpaces();
      if (r.peek() !== '{') throw new FormulaError('\\text vuole le graffe: \\text{…}.', r.i);
      r.i++;
      let v = '';
      while (r.peek() !== undefined && r.peek() !== '}') v += r.src[r.i++];
      if (r.peek() !== '}') throw new FormulaError('Manca «}».', r.i);
      r.i++;
      return { t: 'text', v };
    }
    if (name === 'left' || name === 'right') return readPrimary(r);
    if (FUNCTIONS.has(name)) return { t: 'id', v: name };
    const symbol = SYMBOLS[name];
    if (symbol) return { ...symbol };
    throw new FormulaError(`Comando sconosciuto: \\${name}.`, start);
  }
  if (/\d/.test(c)) {
    let v = '';
    while (/[\d.,]/.test(r.peek() ?? '')) v += r.src[r.i++];
    // «3,» at the end of a list: the comma is punctuation.
    if (/[.,]$/.test(v) && v.length > 1) {
      r.i--;
      v = v.slice(0, -1);
    }
    return { t: 'num', v };
  }
  r.i++;
  if (/\p{L}/u.test(c)) return { t: 'id', v: c };
  if (c === '*') return { t: 'op', v: '·' };
  if ("+-=<>()[]|/!:;,.'%".includes(c)) return { t: 'op', v: c === '-' ? '−' : c };
  if (c === '^' || c === '_') throw new FormulaError(`«${c}» senza la base.`, start);
  return { t: 'op', v: c };
}

export function parseFormula(src: string): FormulaResult {
  const r = new Reader(src);
  try {
    return { ok: true, node: readRow(r, null) };
  } catch (e) {
    if (e instanceof FormulaError) return { ok: false, message: e.message, at: e.at };
    return { ok: false, message: 'Formula non leggibile.', at: 0 };
  }
}

/** The formula as plain words for a text alternative and for searching: `1/x`, `√2`. */
export function formulaToText(node: FormulaNode): string {
  switch (node.t) {
    case 'row':
      return node.items.map(formulaToText).join('');
    case 'num':
    case 'id':
    case 'op':
    case 'text':
      return node.v;
    case 'frac':
      return `(${formulaToText(node.num)})/(${formulaToText(node.den)})`;
    case 'sqrt':
      return `${node.index ? formulaToText(node.index) : ''}√(${formulaToText(node.body)})`;
    case 'script':
      return `${formulaToText(node.base)}${node.sub ? `_${formulaToText(node.sub)}` : ''}${node.sup ? `^${formulaToText(node.sup)}` : ''}`;
  }
}

export type RichSegment =
  | { kind: 'text'; value: string }
  | { kind: 'bold'; value: string }
  | { kind: 'formula'; value: string };

/**
 * A text of the paper in pieces: plain, `**bold**` and `$formula$`; `\$` is a dollar sign. A
 * `$` left open stays text, so a price in a prompt never breaks the sheet.
 */
export function splitRichText(text: string): RichSegment[] {
  const out: RichSegment[] = [];
  let plain = '';
  const flush = () => {
    if (plain) out.push({ kind: 'text', value: plain });
    plain = '';
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '\\' && text[i + 1] === '$') {
      plain += '$';
      i += 2;
      continue;
    }
    if (c === '$') {
      const end = findClosing(text, i + 1);
      if (end > i + 1) {
        flush();
        out.push({ kind: 'formula', value: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (c === '*' && text[i + 1] === '*') {
      const end = text.indexOf('**', i + 2);
      if (end > i + 2) {
        flush();
        out.push({ kind: 'bold', value: text.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }
    plain += c;
    i++;
  }
  flush();
  return out;
}

function findClosing(text: string, from: number): number {
  for (let j = from; j < text.length; j++) {
    if (text[j] === '\\' && text[j + 1] === '$') {
      j++;
      continue;
    }
    if (text[j] === '$') return j;
  }
  return -1;
}
