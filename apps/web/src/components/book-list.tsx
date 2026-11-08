'use client';

import { ArrowSquareOutIcon } from '@phosphor-icons/react';
import type { Adoption } from '@registro/contracts';
import type { ReactNode } from 'react';
import { euro, TEXTBOOK_FORMAT_LABELS } from '@/lib/format';

/**
 * The adopted books of a class as a list (TXT-2): subject, title, authors, publisher, ISBN, price,
 * format, whether required, and the link to the digital version or the publisher's platform. `extra`
 * adds something under a book (the activation code of the student).
 */
export function BookList<B extends Adoption>({
  books,
  extra,
}: {
  books: readonly B[];
  extra?: (book: B) => ReactNode;
}) {
  return (
    <ul className="plain todo-list" style={{ marginTop: 12 }}>
      {books.map((b) => (
        <li key={b.id} className="todo">
          <span className={`tag ${b.required ? 'accent' : 'ink'}`}>
            {b.required ? 'Obbligatorio' : 'Consigliato'}
          </span>
          <div className="what">
            <strong>{b.title}</strong> · {b.subjectName}
            <small>
              {b.authors}, {b.publisher} · ISBN {b.isbn} ·{' '}
              {b.priceCents === null ? 'prezzo non indicato' : euro(b.priceCents)} ·{' '}
              {TEXTBOOK_FORMAT_LABELS[b.format] ?? b.format}
            </small>
            {extra ? extra(b) : null}
          </div>
          {b.digitalUrl ? (
            <div className="actions">
              <a
                className="btn small line"
                href={b.digitalUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ArrowSquareOutIcon size={14} aria-hidden="true" />
                Versione digitale
                <span className="sr-only"> di {b.title} (si apre in una nuova scheda)</span>
              </a>
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
