'use client';

import {
  type ConsentFormSummary,
  ConsentFormSummarySchema,
  ConsentStatusSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { useSession } from '@/components/session';
import {
  Block,
  Dialog,
  Empty,
  ErrorNote,
  Loading,
  PageHead,
  Scroll,
  Segmented,
  Stat,
} from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { CONSENT_KIND_LABELS, formatDate } from '@/lib/format';

type View = 'open' | 'withdrawn' | 'all';

const ANSWER_LABELS: Record<string, [label: string, tone: string]> = {
  accepted: ['Accettato', 'green'],
  refused: ['Rifiutato', 'red'],
};

/**
 * Forms and consents of the school: authorisations, photo releases, participations, with how
 * the answers stand. A form is never deleted: a withdrawn one stays, marked as withdrawn.
 */
export default function ModuliPage() {
  const { call } = useSession();
  const [view, setView] = useState<View>('open');
  const [open, setOpen] = useState<ConsentFormSummary | null>(null);
  const { data, error, reload } = useLoad(
    () => call('/consent-forms', { schema: z.array(ConsentFormSummarySchema) }),
    [call],
  );

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const live = data.filter((f) => !f.cancellation);
  const shown = data.filter(
    (f) => view === 'all' || (view === 'withdrawn' ? f.cancellation : !f.cancellation),
  );

  return (
    <>
      <PageHead
        title="Moduli e consensi"
        subtitle="Autorizzazioni, liberatorie e adesioni inviate alle famiglie, con le risposte"
        aside={
          <div className="stats">
            <Stat label="Moduli aperti" value={live.length} />
            <Stat
              label="Risposte in attesa"
              value={live.reduce((n, f) => n + f.pending, 0)}
              tone={live.some((f) => f.pending > 0) ? 'amber' : undefined}
            />
          </div>
        }
      />
      <Block title="Moduli" hint={`${shown.length} di ${data.length}`}>
        <div style={{ marginTop: 12 }}>
          <Segmented
            label="Quali moduli"
            value={view}
            onChange={setView}
            options={[
              ['open', 'Aperti'],
              ['withdrawn', 'Ritirati'],
              ['all', 'Tutti'],
            ]}
          />
        </div>
        {shown.length === 0 ? (
          <Empty title="Nessun modulo qui.">
            {data.length === 0
              ? 'Le autorizzazioni per le uscite si chiedono da «Uscite e viaggi»; le risposte delle famiglie arrivano qui.'
              : 'Scegli un’altra vista.'}
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Modulo</th>
                  <th scope="col">Tipo</th>
                  <th scope="col">Scadenza</th>
                  <th scope="col" className="r">
                    Risposte
                  </th>
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((f) => (
                  <tr key={f.id} className={f.cancellation ? 'cancelled' : undefined}>
                    <th scope="row">
                      {f.title}
                      {f.version > 1 ? (
                        <span className="muted"> · versione {f.version}</span>
                      ) : null}
                    </th>
                    <td>
                      <span className="tag">{CONSENT_KIND_LABELS[f.kind] ?? 'Modulo'}</span>
                    </td>
                    <td className="num">
                      {f.cancellation ? (
                        <span className="tag red">Ritirato</span>
                      ) : f.deadline ? (
                        formatDate(f.deadline)
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="r num">
                      <span className="green-text">{f.accepted} sì</span>
                      {' · '}
                      <span className="red-text">{f.refused} no</span>
                      {' · '}
                      {f.pending} in attesa <span className="muted">su {f.total}</span>
                    </td>
                    <td className="r">
                      <button type="button" className="btn ghost small" onClick={() => setOpen(f)}>
                        Risposte
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
      </Block>
      {open ? <StatusDialog form={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}

/** Who answered what: the tally by class, then every student with the answer and its date. */
function StatusDialog({ form, onClose }: { form: ConsentFormSummary; onClose: () => void }) {
  const { call, className } = useSession();
  const { data, error, reload } = useLoad(
    () => call(`/consent-forms/${form.id}/status`, { schema: ConsentStatusSchema }),
    [call, form.id],
  );
  return (
    <Dialog title={form.title} onClose={onClose} wide>
      {error ? (
        <ErrorNote error={error} retry={reload} />
      ) : !data ? (
        <Loading rows={4} />
      ) : (
        <>
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Classe</th>
                  <th scope="col" className="r">
                    Accettati
                  </th>
                  <th scope="col" className="r">
                    Rifiutati
                  </th>
                  <th scope="col" className="r">
                    In attesa
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.byClass.map((c) => (
                  <tr key={c.classGroupId ?? 'none'}>
                    <th scope="row">{c.className ?? 'Senza classe'}</th>
                    <td className="r num">{c.accepted}</td>
                    <td className="r num">{c.refused}</td>
                    <td className="r num">
                      {c.pending} <span className="muted">su {c.total}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
          <Scroll style={{ marginTop: 16 }}>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Studente</th>
                  <th scope="col">Classe</th>
                  <th scope="col">Risposta</th>
                </tr>
              </thead>
              <tbody>
                {[...data.students]
                  .sort((a, b) => a.familyName.localeCompare(b.familyName, 'it'))
                  .map((s) => {
                    const answer = s.answer ? ANSWER_LABELS[s.answer] : null;
                    return (
                      <tr key={s.requestId}>
                        <th scope="row">
                          {s.familyName} {s.givenName}
                        </th>
                        <td>{s.classGroupId ? className(s.classGroupId) : '—'}</td>
                        <td>
                          {answer ? (
                            <>
                              <span className={`tag ${answer[1]}`}>{answer[0]}</span>
                              {s.respondedAt ? (
                                <span className="muted">
                                  {' '}
                                  {s.respondentRole === 'self'
                                    ? 'dallo studente'
                                    : 'dalla famiglia'}{' '}
                                  il {formatDate(s.respondedAt.slice(0, 10))}
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <span className="tag amber">In attesa</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </Scroll>
        </>
      )}
    </Dialog>
  );
}
