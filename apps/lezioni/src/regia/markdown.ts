/**
 * The light Markdown of the study text (plan docs/plans/2026-11-21-lezioni.md §7), as arthistory writes
 * it: **bold**, *italics*, lines with «- » or «1. » for lists, paragraphs at a blank line; a paragraph all
 * in italics is a note. Nothing else: no links, no headings, no HTML (a tag stays text). Pure, so the
 * Regia, the editor (LEZ-11) and the handout read it the same.
 */

export type MarkdownBlock =
  | { kind: 'p'; text: string; note: boolean }
  | { kind: 'ul' | 'ol'; items: string[] };

export type InlinePart = { kind: 'text' | 'strong' | 'em'; text: string };

const UL_ITEM = /^\s*[-*+]\s+/;
const OL_ITEM = /^\s*\d+[.)]\s+/;

export function markdownBlocks(md: string): MarkdownBlock[] {
  const out: MarkdownBlock[] = [];
  for (const piece of md.replace(/\r\n/g, '\n').split(/\n\s*\n/)) {
    const lines = piece.split('\n').filter((l) => l.trim());
    const first = lines[0];
    if (first === undefined) continue;
    const ul = lines.every((l) => UL_ITEM.test(l));
    if (ul || lines.every((l) => OL_ITEM.test(l))) {
      const kind = ul ? 'ul' : 'ol';
      const items = lines.map((l) => l.replace(ul ? UL_ITEM : OL_ITEM, '').trim());
      const last = out[out.length - 1];
      if (last && last.kind === kind) last.items.push(...items);
      else out.push({ kind, items });
      continue;
    }
    const text = lines.map((l) => l.trim()).join(' ');
    const note = text.match(/^\*([^*][\s\S]*[^*])\*$/) ?? text.match(/^_([^_][\s\S]*[^_])_$/);
    if (note?.[1] && !note[1].includes('*'))
      out.push({ kind: 'p', text: note[1].trim(), note: true });
    else out.push({ kind: 'p', text, note: false });
  }
  return out;
}

const dropEscapes = (s: string) => s.replace(/\\([\\`*_{}[\]()#+\-.!<>~|])/g, '$1');

/** Bold and italics inside a line, as parts of text: whoever draws them never reads HTML. */
export function inlineParts(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const re = /\*\*([^*]+?)\*\*|__([^_]+?)__|(?<!\\)\*([^*\s][^*]*?)(?<!\\)\*|_([^_\s][^_]*?)_/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) parts.push({ kind: 'text', text: dropEscapes(text.slice(last, at)) });
    const strong = m[1] ?? m[2];
    parts.push(
      strong !== undefined
        ? { kind: 'strong', text: dropEscapes(strong) }
        : { kind: 'em', text: dropEscapes(m[3] ?? m[4] ?? '') },
    );
    last = at + m[0].length;
  }
  if (last < text.length) parts.push({ kind: 'text', text: dropEscapes(text.slice(last)) });
  return parts;
}

const clean = (s: string) =>
  inlineParts(s)
    .map((p) => p.text)
    .join('');

/** The text without marks: for counting, for a voice, for a plain export. */
export function plainText(md: string): string {
  return markdownBlocks(md)
    .map((b) =>
      b.kind === 'p'
        ? clean(b.text)
        : b.items.map((v, i) => `${b.kind === 'ul' ? '–' : `${i + 1}.`} ${clean(v)}`).join('\n'),
    )
    .join('\n\n');
}
