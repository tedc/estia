'use client';

import { EnrollmentSchema, StudentGuardiansSchema, StudentSchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { addDays, formatDate, todayIso } from '@/lib/format';

const RELATIONS = {
  mother: 'Madre',
  father: 'Padre',
  legal_guardian: 'Tutore legale',
  other: 'Altro',
};

/** The office's card of one student: personal data, class with history of the year, family. */
export default function OfficeStudentPage() {
  const { id } = useParams<{ id: string }>();
  const { call, directory, reload: reloadDirectory } = useSession();
  const toast = useToast();
  const today = todayIso();
  const [moving, setMoving] = useState(false);
  const { data, error, reload } = useLoad(async () => {
    const [students, enrollments, family] = await Promise.all([
      call('/students', { schema: z.array(StudentSchema) }),
      Promise.all(
        (directory?.classes ?? []).map((c) =>
          call(`/classes/${c.id}/enrollments?date=${today}`, { schema: z.array(EnrollmentSchema) }),
        ),
      ),
      call(`/students/${id}/guardians`, { schema: StudentGuardiansSchema }),
    ]);
    return {
      family,
      student: students.find((s) => s.id === id) ?? null,
      enrollment: enrollments.flat().find((e) => e.studentId === id) ?? null,
    };
  }, [call, directory, id, today]);

  async function addGuardian(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const taxCode = String(f.get('taxCode') ?? '').trim();
    const email = String(f.get('email')).trim().toLowerCase();
    // A parent of another student is already a member: link them, do not add them twice.
    const known = directory?.members.find((m) => m.email === email && m.role === 'guardian');
    const ok = await toast.run(async () => {
      const userId =
        known?.userId ??
        (
          await call<{ userId: string }>('/members', {
            method: 'POST',
            body: {
              email,
              displayName: String(f.get('displayName')).trim(),
              role: 'guardian',
              ...(taxCode ? { taxCode } : {}),
            },
          })
        ).userId;
      await call('/guardianships', {
        method: 'POST',
        body: {
          studentId: id,
          userId,
          relationship: String(f.get('relationship')),
          canJustify: f.get('canJustify') === 'on',
          receivesCommunications: f.get('receivesCommunications') === 'on',
        },
      });
    }, 'Genitore collegato: entra con SPID o CIE con la sua email');
    if (ok) {
      form.reset();
      reloadDirectory();
      void reload();
    }
  }

  async function linkAccount(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const email = String(new FormData(form).get('email')).trim().toLowerCase();
    const ok = await toast.run(
      () => call(`/students/${id}/account`, { method: 'POST', body: { email } }),
      'Account collegato: lo studente entra con SPID o CIE con questa email',
    );
    if (ok) form.reset();
  }

  async function move(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const startsOn = String(f.get('startsOn'));
    const ok = await toast.run(async () => {
      if (data?.enrollment)
        await call(`/enrollments/${data.enrollment.id}/end`, {
          method: 'POST',
          body: { endsOn: addDays(startsOn, -1) },
        });
      await call('/enrollments', {
        method: 'POST',
        body: { studentId: id, classGroupId: String(f.get('classGroupId')), startsOn },
      });
    }, 'Iscrizione aggiornata: voti e assenze restano con lo studente');
    if (ok) {
      setMoving(false);
      void reload();
    }
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  if (!data.student) return <ErrorNote error="Studente non trovato." />;
  const s = data.student;
  const cls = directory?.classes.find((c) => c.id === data.enrollment?.classGroupId);
  return (
    <>
      <PageHead
        crumbs={<Link href="/segreteria/studenti">Studenti</Link>}
        title={`${s.givenName} ${s.familyName}`}
        subtitle={
          cls
            ? `${cls.name}, iscritto dal ${formatDate(data.enrollment?.startsOn ?? '')}`
            : 'Non iscritto a nessuna classe'
        }
        aside={
          <div className="actions">
            <Link className="btn line" href={`/studenti/${id}`}>
              Registro dello studente
            </Link>
            <button type="button" className="btn" onClick={() => setMoving(true)}>
              {cls ? 'Cambia classe' : 'Iscrivi a una classe'}
            </button>
          </div>
        }
      />
      <div className="cols">
        <Block title="Dati anagrafici">
          <dl className="props">
            <dt>Nome</dt>
            <dd>{s.givenName}</dd>
            <dt>Cognome</dt>
            <dd>{s.familyName}</dd>
            <dt>Nato il</dt>
            <dd>{formatDate(s.birthDate)}</dd>
            <dt>Classe</dt>
            <dd>{cls?.name ?? '–'}</dd>
          </dl>
          {moving ? (
            <form className="form" style={{ marginTop: 16 }} onSubmit={move}>
              <div className="form-row">
                <label className="field">
                  Nuova classe
                  <select name="classGroupId">
                    {(directory?.classes ?? [])
                      .filter((c) => c.id !== cls?.id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="field">
                  Dal
                  <input type="date" name="startsOn" defaultValue={today} required />
                </label>
              </div>
              <div className="actions">
                <button type="submit" className="btn accent">
                  Conferma
                </button>
                <button type="button" className="btn ghost" onClick={() => setMoving(false)}>
                  Annulla
                </button>
              </div>
            </form>
          ) : null}
        </Block>
        <Block
          title="Account dello studente"
          hint="Per gli studenti che usano il registro: entrano con SPID o CIE, senza password"
        >
          <form className="form" style={{ marginTop: 12 }} onSubmit={linkAccount}>
            <label className="field">
              Email (quella dell’identità SPID o CIE dello studente)
              <input name="email" type="email" required />
            </label>
            <button type="submit" className="btn" style={{ width: 'fit-content' }}>
              Collega l’account
            </button>
          </form>
        </Block>
        <Block
          title="Famiglia"
          hint="Genitori e tutori entrano con SPID o CIE: non serve una password"
        >
          {data.family.guardians.length === 0 ? (
            <p className="muted">Nessun genitore o tutore collegato.</p>
          ) : (
            <ul className="plain">
              {data.family.guardians.map((g) => (
                <li key={g.guardianshipId}>
                  <strong>{g.displayName}</strong> · {RELATIONS[g.relationship]}
                  {g.canJustify ? ' · giustifica' : ''}
                  {g.receivesCommunications ? ' · riceve le comunicazioni' : ''}
                  {g.accessDenied ? (
                    <span className="tag amber" style={{ marginLeft: 8 }}>
                      Escluso: {g.accessDeniedReason}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {data.family.isAdult ? (
            <p className="muted">Maggiorenne dal {formatDate(data.family.adulthoodDate)}.</p>
          ) : null}
          <form className="form" style={{ marginTop: 12 }} onSubmit={addGuardian}>
            <div className="form-row">
              <label className="field">
                Nome e cognome
                <input name="displayName" required maxLength={200} />
              </label>
              <label className="field">
                Rapporto
                <select name="relationship">
                  {Object.entries(RELATIONS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-row">
              <label className="field">
                Email (quella dell’identità SPID o CIE)
                <input name="email" type="email" required />
              </label>
              <label className="field">
                Codice fiscale
                <input name="taxCode" maxLength={16} />
              </label>
            </div>
            <label className="check">
              <input type="checkbox" name="canJustify" defaultChecked /> Può giustificare
            </label>
            <label className="check">
              <input type="checkbox" name="receivesCommunications" defaultChecked /> Riceve le
              comunicazioni
            </label>
            <button type="submit" className="btn" style={{ width: 'fit-content' }}>
              Collega il genitore
            </button>
          </form>
        </Block>
      </div>
    </>
  );
}
