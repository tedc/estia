import { type FormulaNode, formulaToText, parseFormula, splitRichText } from '@registro/test-paper';
import { createElement, Fragment, type ReactNode } from 'react';

/**
 * Formulas drawn as MathML: the browser lays them out, prints them sharp, and screen readers
 * read them. JSX has no MathML types, so the elements are made by name.
 */
function node(n: FormulaNode, key?: number): ReactNode {
  const el = (tag: string, ...children: ReactNode[]) => createElement(tag, { key }, ...children);
  switch (n.t) {
    case 'row':
      return el('mrow', ...n.items.map((x, i) => node(x, i)));
    case 'num':
      return el('mn', n.v);
    case 'id':
      return n.v.length > 1
        ? createElement('mi', { key, mathvariant: 'normal' }, n.v)
        : el('mi', n.v);
    case 'op':
      return el('mo', n.v);
    case 'text':
      return el('mtext', n.v);
    case 'frac':
      return el('mfrac', node(n.num, 0), node(n.den, 1));
    case 'sqrt':
      return n.index
        ? el('mroot', node(n.body, 0), node(n.index, 1))
        : el('msqrt', node(n.body, 0));
    case 'script':
      if (n.sub && n.sup) return el('msubsup', node(n.base, 0), node(n.sub, 1), node(n.sup, 2));
      if (n.sub) return el('msub', node(n.base, 0), node(n.sub, 1));
      return el('msup', node(n.base, 0), node(n.sup as FormulaNode, 1));
  }
}

export function Formula({ source, display = false }: { source: string; display?: boolean }) {
  const parsed = parseFormula(source);
  if (!parsed.ok) return <code className="formula-broken">{source}</code>;
  return createElement(
    'math',
    {
      display: display ? 'block' : 'inline',
      className: 'formula',
      'aria-label': formulaToText(parsed.node),
    },
    node(parsed.node),
  );
}

/** A text of the paper: plain words, `**bold**`, `$formula$`. */
export function RichText({ text }: { text: string }) {
  return (
    <>
      {splitRichText(text).map((s, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of a text have only their place.
        <Fragment key={`${i}-${s.kind}`}>
          {s.kind === 'text' ? s.value : null}
          {s.kind === 'bold' ? <strong>{s.value}</strong> : null}
          {s.kind === 'formula' ? <Formula source={s.value} /> : null}
        </Fragment>
      ))}
    </>
  );
}
