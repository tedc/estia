'use client';

import { CreatedResponseSchema, EnrollmentSchema, StudentSchema } from '@registro/contracts';
import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import {
  Avatar,
  Block,
  Dialog,
  Empty,
  ErrorNote,
  Loading,
  PageHead,
  Scroll,
} from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { byName, formatDate, todayIso } from '@/lib/format';

/** Every student of the school with their class; search, add, enrol. */
export default function OfficeStudentsPage() {
  const { call, directory } = useSession();
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const today = todayIso();
  const { data, error, reload } = useLoad(async () => {
    const [students, enrollments] = await Promise.all([
      call('/students', { schema: z.array(StudentSchema) }),
      Promise.all(
        (directory?.classes ?? []).map((c) =>
          call(`/classes/${c.id}/enrollments?date=${today}`, { schema: z.array(EnrollmentSchema) }),
        ),
      ),
    ]);
    return { students, enrollments: enrollments.flat() };
  }, [call, directory, today]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const taxCode = String(f.get('taxCode') ?? '').trim();
    const classGroupId = String(f.get('classGroupId') ?? '');
    const ok = await toast.run(async () => {
      const { id } = await call('/students', {
        method: 'POST',
        schema: CreatedResponseSchema,
        body: {
          givenName: String(f.get('givenName')).trim(),
          familyName: String(f.get('familyName')).trim(),
          birthDate: String(f.get('birthDate')),
          ...(taxCode ? { taxCode } : {}),
        },
      });
      if (classGroupId)
        await call('/enrollments', {
          method: 'POST',
          body: { studentId: id, classGroupId, startsOn: String(f.get('startsOn')) },
        });
    }, 'Studente aggiunto');
    if (ok) {
      setAdding(false);
      void reload();
    }
  }

  const className = (id: string) => directory?.classes.find((c) => c.id === id)?.name ?? '';
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const rows = (data?.students ?? [])
    .filter((s) => words.every((w) => `${s.familyName} ${s.givenName}`.toLowerCase().includes(w)))
    .sort(byName);

  return (
    <>
      <PageHead
        title="Studenti"
        subtitle={
          data
            ? `${data.students.length} studenti, ${new Set(data.enrollments.map((e) => e.studentId)).size} iscritti a una classe oggi`
            : undefined
        }
        aside={
          <div className="actions">
            <label className="sr-only" htmlFor="q">
              Cerca uno studente
            </label>
            <input
              id="q"
              className="input"
              placeholder="Cerca per nome"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{ width: 220 }}
            />
            <button type="button" className="btn" onClick={() => setAdding(true)}>
              Nuovo studente
            </button>
          </div>
        }
      />
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading />
      ) : rows.length === 0 ? (
        <Empty title={query ? `Nessuno studente per «${query}».` : 'Nessuno studente.'}>
          Aggiungili con «Nuovo studente».
        </Empty>
      ) : (
        <Block title="Anagrafiche">
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Studente</th>
                  <th scope="col">Nato il</th>
                  <th scope="col">Classe</th>
                  <th scope="col" className="r">
                    Scheda
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => {
                  const enrollment = data.enrollments.find((e) => e.studentId === s.id);
                  return (
                    <tr key={s.id}>
                      <th scope="row">
                        <div className="who">
                          <Avatar givenName={s.givenName} familyName={s.familyName} />
                          <Link href={`/segreteria/studenti/${s.id}`} style={{ color: 'inherit' }}>
                            {s.familyName} {s.givenName}
                          </Link>
                        </div>
                      </th>
                      <td className="num">{formatDate(s.birthDate)}</td>
                      <td>
                        {enrollment ? (
                          className(enrollment.classGroupId)
                        ) : (
                          <span className="tag amber">Senza classe</span>
                        )}
                      </td>
                      <td className="r">
                        <Link className="btn small ghost" href={`/studenti/${s.id}`}>
                          Registro
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Scroll>
        </Block>
      )}
      {adding ? (
        <Dialog title="Nuovo studente" onClose={() => setAdding(false)}>
          <form className="form" onSubmit={add}>
            <div className="form-row">
              <label className="field">
                Nome
                <input name="givenName" required maxLength={100} />
              </label>
              <label className="field">
                Cognome
                <input name="familyName" required maxLength={100} />
              </label>
            </div>
            <div className="form-row">
              <label className="field">
                Data di nascita
                <input name="birthDate" type="date" required />
              </label>
              <label className="field">
                Codice fiscale
                <input name="taxCode" maxLength={16} autoCapitalize="characters" />
              </label>
            </div>
            <div className="form-row">
              <label className="field">
                Classe
                <select name="classGroupId" defaultValue="">
                  <option value="">Per ora nessuna</option>
                  {(directory?.classes ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Iscritto dal
                <input name="startsOn" type="date" defaultValue={today} />
              </label>
            </div>
            <div className="actions">
              <button type="submit" className="btn accent">
                Aggiungi
              </button>
              <button type="button" className="btn ghost" onClick={() => setAdding(false)}>
                Annulla
              </button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}
