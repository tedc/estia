'use client';

import { KeyIcon } from '@phosphor-icons/react';
import { type StudentBookList, StudentBookListSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { BookList } from '@/components/book-list';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Dialog, Empty, ErrorNote, Loading, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { euro } from '@/lib/format';

type Book = StudentBookList['books'][number];

/**
 * The books of the class for the student and the family (TXT-2): required and recommended ones
 * (as the school shows them), with price, totals and the link to the digital version; the
 * activation code of each book is kept here, seen only by the student and the family.
 */
export default function FamilyBooksPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call } = useSession();
  const toast = useToast();
  const [editing, setEditing] = useState<Book | null>(null);
  const { data, error, reload } = useLoad(
    () => call(`/students/${sid}/textbooks`, { schema: StudentBookListSchema }),
    [call, sid],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const required = data.books.filter((b) => b.required);
  const recommended = data.books.filter((b) => !b.required);

  async function saveCode(book: Book, code: string | null) {
    const ok = await toast.run(
      () =>
        call(`/students/${sid}/textbooks/${book.id}/activation-code`, {
          method: 'POST',
          body: { code },
        }),
      code === null ? 'Codice rimosso' : 'Codice salvato',
    );
    if (ok) {
      setEditing(null);
      void reload();
    }
  }

  const codeOf = (b: Book) =>
    data.canSaveCodes ? (
      <div className="actions" style={{ marginTop: 4 }}>
        {b.activationCode ? (
          <span>
            Codice di attivazione: <code>{b.activationCode}</code>
          </span>
        ) : null}
        <button type="button" className="btn small ghost" onClick={() => setEditing(b)}>
          <KeyIcon size={14} aria-hidden="true" />
          {b.activationCode ? 'Cambia il codice' : 'Salva il codice di attivazione'}
          <span className="sr-only"> di {b.title}</span>
        </button>
      </div>
    ) : null;

  return (
    <>
      <h1 className="title">Libri di testo</h1>
      {data.classGroupId === null ? (
        <Empty title="Nessuna classe oggi.">
          I libri compaiono quando lo studente è iscritto a una classe: chiedi alla segreteria.
        </Empty>
      ) : data.books.length === 0 ? (
        <Empty title="Nessun libro adottato per la classe.">
          L’elenco compare dopo la delibera del collegio dei docenti sulle adozioni.
        </Empty>
      ) : (
        <>
          <div className="stats" style={{ marginTop: 12 }}>
            <Stat label="Obbligatori" value={euro(data.totalCents)} />
            {recommended.length > 0 ? (
              <Stat label="Consigliati" value={euro(data.recommendedTotalCents)} />
            ) : null}
          </div>
          {data.unpricedBooks > 0 ? (
            <p className="label">
              {data.unpricedBooks === 1
                ? 'Un libro non ha il prezzo: il totale può essere più alto.'
                : `${data.unpricedBooks} libri non hanno il prezzo: il totale può essere più alto.`}
            </p>
          ) : null}
          {required.length > 0 ? (
            <section className="block" aria-label="Libri obbligatori">
              <div className="block-head">
                <h2>Obbligatori</h2>
              </div>
              <BookList books={required} extra={codeOf} />
            </section>
          ) : null}
          {recommended.length > 0 ? (
            <section className="block" aria-label="Libri consigliati">
              <div className="block-head">
                <h2>Consigliati</h2>
              </div>
              <BookList books={recommended} extra={codeOf} />
            </section>
          ) : null}
        </>
      )}
      {editing ? (
        <Dialog
          title={`Codice di attivazione di ${editing.title}`}
          onClose={() => setEditing(null)}
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const code = String(new FormData(e.currentTarget).get('code') ?? '').trim();
              void saveCode(editing, code || null);
            }}
          >
            <label className="field">
              Codice
              <input
                name="code"
                maxLength={100}
                autoComplete="off"
                spellCheck={false}
                defaultValue={editing.activationCode ?? ''}
                aria-describedby="activation-code-hint"
              />
            </label>
            <p id="activation-code-hint" className="label">
              È stampato nel libro e sblocca la versione digitale. Lo vedete solo tu e la tua
              famiglia; lascia vuoto per toglierlo.
            </p>
            <div className="actions">
              <button type="submit" className="btn accent">
                Salva
              </button>
              {editing.activationCode ? (
                <button
                  type="button"
                  className="btn line"
                  onClick={() => void saveCode(editing, null)}
                >
                  Rimuovi
                </button>
              ) : null}
            </div>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}
