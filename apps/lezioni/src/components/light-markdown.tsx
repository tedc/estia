import type { ReactNode } from 'react';
import { inlineParts, markdownBlocks } from '../regia/markdown';

/** A line with its bold and italics: text only, never HTML. */
export function Inline({ text }: { text: string }): ReactNode {
  return inlineParts(text).map((p, k) =>
    p.kind === 'strong' ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a line, in order.
      <strong key={k}>{p.text}</strong>
    ) : p.kind === 'em' ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a line, in order.
      <em key={k}>{p.text}</em>
    ) : (
      p.text
    ),
  );
}

/** The light Markdown of the study text (`regia/markdown.ts`): paragraphs, notes, lists. */
export function LightMarkdown({ text }: { text: string }) {
  return markdownBlocks(text).map((b, k) =>
    b.kind === 'p' ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the blocks of a text, in order.
      <p key={k} className={b.note ? 'md-note' : undefined}>
        {b.note ? (
          <em>
            <Inline text={b.text} />
          </em>
        ) : (
          <Inline text={b.text} />
        )}
      </p>
    ) : b.kind === 'ul' ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: the blocks of a text, in order.
      <ul key={k}>
        {b.items.map((item, j) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the items of a list, in order.
          <li key={j}>
            <Inline text={item} />
          </li>
        ))}
      </ul>
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: the blocks of a text, in order.
      <ol key={k}>
        {b.items.map((item, j) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the items of a list, in order.
          <li key={j}>
            <Inline text={item} />
          </li>
        ))}
      </ol>
    ),
  );
}
