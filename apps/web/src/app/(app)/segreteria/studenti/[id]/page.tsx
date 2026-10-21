'use client';

import { EnrollmentHistorySchema, StudentSchema } from '@registro/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { END_REASON_LABELS, formatDate, todayIso } from '@/lib/format';

const RELATIONS = {
  mother: 'Madre',
  father: 'Padre',
  legal_guardian: 'Tutore legale',
  other: 'Altro',
};

/**
 * The office's card of one student: personal data, the path through the school (never deleted),
 * class change, transfer or withdrawal, family.
 */
export default function OfficeStudentPage() {
  const { id } = useParams<{ id: string }>();
  const { call, directory, reload: reloadDirectory } = useSession();
  const toast = useToast();
  const today = todayIso();
  const [dialog, setDialog] = useState<'move' | 'leave' | null>(null);
  const { data, error, reload } = useLoad(async () => {
    const [students, history] = await Promise.all([
      call('/students', { schema: z.array(StudentSchema) }),
      call(`/students/${id}/enrollments`, { schema: EnrollmentHistorySchema }),
    ]);
    return { student: students.find((s) => s.id === id) ?? null, history };
  }, [call, id]);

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
    }
  }

  async function submit(action: () => Promise<unknown>, done: string) {
    const ok = await toast.run(action, done);
    if (ok) {
      setDialog(null);
      void reload();
    }
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  if (!data.student) return <ErrorNote error="Studente non trovato." />;
  const s = data.student;
  const history = [...data.history].sort((a, b) => b.startsOn.localeCompare(a.startsOn));
  const current = history.find((h) => h.startsOn <= today && (!h.endsOn || h.endsOn >= today));
  const upcoming = history.find((h) => h.startsOn > today && !h.endsOn);
  const active = current ?? upcoming;
  return (
    <>
      <PageHead
        crumbs={<Link href="/segreteria/studenti">Studenti</Link>}
        title={`${s.givenName} ${s.familyName}`}
        subtitle={
          current
            ? `${current.className}, iscritto dal ${formatDate(current.startsOn)}${current.endsOn ? `, fino al ${formatDate(current.endsOn)}` : ''}`
            : 'Non iscritto a nessuna classe oggi'
        }
        aside={
          <div className="actions">
            <Link className="btn line" href={`/studenti/${id}`}>
              Registro dello studente
            </Link>
            <button type="button" className="btn line" onClick={() => setDialog('move')}>
              {active ? 'Cambia classe' : 'Iscrivi a una classe'}
            </button>
            {active && !active.endsOn ? (
              <button type="button" className="btn line" onClick={() => setDialog('leave')}>
                Trasferimento o ritiro
              </button>
            ) : null}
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
            <dd>{current?.className ?? '–'}</dd>
          </dl>
        </Block>
        <Block title="Percorso a scuola" hint="Non si cancella">
          {history.length === 0 ? (
            <p className="label" style={{ marginTop: 12 }}>
              Nessuna iscrizione: iscrivi lo studente con «Iscrivi a una classe».
            </p>
          ) : (
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Anno</th>
                    <th scope="col">Classe</th>
                    <th scope="col">Periodo</th>
                    <th scope="col">Come è finita</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.id}>
                      <td className="num">{h.schoolYearLabel}</td>
                      <th scope="row">{h.className}</th>
                      <td className="num">
                        dal {formatDate(h.startsOn)}
                        {h.endsOn ? ` al ${formatDate(h.endsOn)}` : ''}
                      </td>
                      <td>
                        {h.endsOn ? (
                          <>
                            {END_REASON_LABELS[h.endReason ?? 'other']}
                            {h.destination ? `, verso ${h.destination}` : ''}
                          </>
                        ) : (
                          <span className="tag green">In corso</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
        </Block>
      </div>
      <Block
        title="Famiglia"
        hint="Genitori e tutori entrano con SPID o CIE: non serve una password"
      >
        <form className="form" style={{ marginTop: 12, maxWidth: 680 }} onSubmit={addGuardian}>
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

      {dialog === 'move' ? (
        <Dialog
          title={active ? 'Cambia classe' : 'Iscrivi a una classe'}
          onClose={() => setDialog(null)}
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const classGroupId = String(f.get('classGroupId'));
              const from = String(f.get('from'));
              void submit(
                () =>
                  active
                    ? call(`/enrollments/${active.id}/class-change`, {
                        method: 'POST',
                        body: { classGroupId, from },
                      })
                    : call('/enrollments', {
                        method: 'POST',
                        body: { studentId: id, classGroupId, startsOn: from },
                      }),
                'Iscrizione aggiornata: voti e assenze restano con lo studente',
              );
            }}
          >
            {active ? (
              <p className="label">
                L’iscrizione alla {active.className} finisce il giorno prima: lo storico resta.
              </p>
            ) : null}
            <div className="form-row">
              <label className="field">
                {active ? 'Nuova classe' : 'Classe'}
                <select name="classGroupId">
                  {(directory?.classes ?? [])
                    .filter((c) => c.id !== active?.classGroupId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="field">
                Dal
                <input type="date" name="from" defaultValue={today} required />
              </label>
            </div>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Conferma
            </button>
          </form>
        </Dialog>
      ) : null}
      {dialog === 'leave' && active ? (
        <Dialog title="Trasferimento o ritiro" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const destination = String(f.get('destination') ?? '').trim();
              const note = String(f.get('note') ?? '').trim();
              void submit(
                () =>
                  call(`/enrollments/${active.id}/end`, {
                    method: 'POST',
                    body: {
                      endsOn: String(f.get('endsOn')),
                      reason: String(f.get('reason')),
                      ...(destination ? { destination } : {}),
                      ...(note ? { note } : {}),
                    },
                  }),
                'Iscrizione chiusa: lo studente esce dalla classe dal giorno dopo',
              );
            }}
          >
            <p className="label">
              Lo studente resta nella {active.className} fino all’ultimo giorno indicato; voti,
              assenze e storico restano.
            </p>
            <fieldset className="stack tight" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="label">Motivo</legend>
              {(['transferred', 'withdrawn', 'other'] as const).map((r) => (
                <label key={r} className="check">
                  <input
                    type="radio"
                    name="reason"
                    value={r}
                    defaultChecked={r === 'transferred'}
                  />{' '}
                  {END_REASON_LABELS[r]}
                </label>
              ))}
            </fieldset>
            <div className="form-row">
              <label className="field">
                Ultimo giorno in classe
                <input type="date" name="endsOn" defaultValue={today} required />
              </label>
              <label className="field">
                Scuola di destinazione (per un trasferimento)
                <input name="destination" maxLength={300} />
              </label>
            </div>
            <label className="field">
              Nota (facoltativa)
              <input name="note" maxLength={1000} />
            </label>
            <button type="submit" className="btn danger" style={{ width: 'fit-content' }}>
              Chiudi l’iscrizione
            </button>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}
