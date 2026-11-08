'use client';

import { ClassBookListSchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BookList } from '@/components/book-list';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { Block, Empty, ErrorNote, Loading, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { euro } from '@/lib/format';

/**
 * The adopted books of the class, for its teachers (TXT-2): opened from the tab or from a lesson
 * (`?materia=` keeps the books of its subject), with the link to the digital version.
 */
export default function ClassBooksPage() {
  const { id } = useParams<{ id: string }>();
  const { call } = useSession();
  const [subjectId, setSubjectId] = useState('');
  useEffect(() => {
    setSubjectId(new URLSearchParams(window.location.search).get('materia') ?? '');
  }, []);
  const { data, error, reload } = useLoad(
    () => call(`/classes/${id}/textbooks`, { schema: ClassBookListSchema }),
    [call, id],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const subjects = [...new Map(data.books.map((b) => [b.subjectId, b.subjectName])).entries()];
  const shown = subjectId ? data.books.filter((b) => b.subjectId === subjectId) : data.books;

  return (
    <Block
      title="Libri di testo della classe"
      hint="Adottati dal collegio dei docenti; le proposte per il prossimo anno sono in Libri di testo"
      action={
        subjects.length > 1 ? (
          <SelectField
            className="compact inline-label"
            label="Materia"
            value={subjectId}
            onChange={setSubjectId}
            options={[['', 'Tutte'] as const, ...subjects.map(([v, l]) => [v, l] as const)]}
          />
        ) : null
      }
    >
      {data.books.length === 0 ? (
        <Empty title="Nessun libro adottato per questa classe.">
          Proponi i libri da <Link href="/libri">Libri di testo</Link>: compaiono qui dopo la
          delibera del collegio.
        </Empty>
      ) : (
        <>
          <div className="stats" style={{ marginTop: 12 }}>
            <Stat label="Obbligatori" value={euro(data.totalCents)} />
            {data.capCents ? <Stat label="Tetto di spesa" value={euro(data.capCents)} /> : null}
          </div>
          {shown.length === 0 ? (
            <Empty title="Nessun libro per questa materia.">Scegli «Tutte» per l’elenco.</Empty>
          ) : (
            <BookList books={shown} />
          )}
        </>
      )}
    </Block>
  );
}
