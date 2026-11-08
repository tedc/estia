'use client';

import { StudentTextbookLoansSchema } from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useSession } from '@/components/session';
import { RequestForm } from '@/components/textbook-loan-request';
import { Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  euro,
  formatDate,
  TEXTBOOK_AID_KIND_LABELS,
  TEXTBOOK_COPY_CONDITION_LABELS,
  TEXTBOOK_LOAN_REQUEST_STATUS_LABELS,
  TEXTBOOK_NOT_ADMITTED_LABELS,
} from '@/lib/format';

/**
 * The books the school lends to the student (comodato d'uso): what is on loan and by when it goes
 * back, the request and where it stands, the contributions and vouchers received.
 */
export default function FamilyTextbookLoansPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call } = useSession();
  const [asking, setAsking] = useState(false);
  const { data, error, reload } = useLoad(
    () => call(`/students/${sid}/textbook-loans`, { schema: StudentTextbookLoansSchema }),
    [call, sid],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const out = data.loans.filter((l) => !l.returnedOn);
  const back = data.loans.filter((l) => l.returnedOn);
  const pending = data.requests.find((r) => r.status === 'submitted');
  return (
    <>
      <h1 className="title">Libri in comodato</h1>
      <p className="subtitle">I libri che la scuola presta, e quando vanno restituiti.</p>

      <section className="block" aria-labelledby="in-prestito">
        <div className="block-head">
          <h2 id="in-prestito">In prestito</h2>
        </div>
        {out.length === 0 ? (
          <Empty title="Nessun libro in prestito.">
            Se la scuola accoglie la domanda, qui trovi i libri consegnati e la data in cui
            restituirli.
          </Empty>
        ) : (
          <ul className="plain todo-list">
            {out.map((l) => (
              <li key={l.id} className="todo">
                <div className="what">
                  {l.title}
                  <small>
                    Copia {l.inventoryNumber}, consegnata il {formatDate(l.deliveredOn)} in stato «
                    {TEXTBOOK_COPY_CONDITION_LABELS[l.conditionOut] ?? l.conditionOut}»
                  </small>
                </div>
                <span className={`tag ${l.overdue ? 'red' : 'amber'}`}>
                  {l.overdue ? 'Da restituire, in ritardo: ' : 'Da restituire entro il '}
                  {formatDate(l.dueOn)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="block" aria-labelledby="domanda">
        <div className="block-head">
          <h2 id="domanda">Domanda</h2>
          {!pending && !asking ? (
            <div className="actions">
              <button type="button" className="btn small" onClick={() => setAsking(true)}>
                Presenta la domanda
              </button>
            </div>
          ) : null}
        </div>
        {asking ? (
          <RequestForm
            studentId={sid}
            onDone={() => {
              setAsking(false);
              void reload();
            }}
          />
        ) : data.requests.length === 0 ? (
          <Empty title="Nessuna domanda presentata.">
            Per avere i libri in comodato presenta la domanda: la scuola la mette in graduatoria con
            i suoi criteri.
          </Empty>
        ) : (
          <ul className="plain todo-list">
            {data.requests.map((r) => {
              const [label, tone] = TEXTBOOK_LOAN_REQUEST_STATUS_LABELS[r.status] ?? [r.status, ''];
              return (
                <li key={r.id} className="todo">
                  <div className="what">
                    Presentata il {formatDate(r.submittedAt.slice(0, 10))}
                    <small>
                      {r.status === 'submitted' && r.position
                        ? `In graduatoria al posto ${r.position}. `
                        : ''}
                      {!r.admitted && r.notAdmittedReason
                        ? `Fuori graduatoria: ${TEXTBOOK_NOT_ADMITTED_LABELS[r.notAdmittedReason] ?? r.notAdmittedReason}. `
                        : ''}
                      {r.decisionNote ?? ''}
                    </small>
                  </div>
                  <span className={`tag ${tone}`}>{label}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {data.aids.length > 0 ? (
        <section className="block" aria-labelledby="contributi">
          <div className="block-head">
            <h2 id="contributi">Contributi e buoni libri</h2>
          </div>
          <ul className="plain todo-list">
            {data.aids.map((a) => (
              <li key={a.id} className="todo">
                <div className="what">
                  {TEXTBOOK_AID_KIND_LABELS[a.kind] ?? a.kind}
                  <small>
                    {a.source}, ricevuto il {formatDate(a.receivedOn)}
                  </small>
                </div>
                <strong className="num">{euro(a.amountCents)}</strong>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {back.length > 0 ? (
        <section className="block" aria-labelledby="restituiti">
          <div className="block-head">
            <h2 id="restituiti">Restituiti</h2>
          </div>
          <ul className="plain todo-list">
            {back.map((l) => (
              <li key={l.id} className="todo">
                <div className="what">
                  {l.title}
                  <small>
                    Restituito il {formatDate(l.returnedOn ?? '')}
                    {l.conditionIn
                      ? `, stato «${TEXTBOOK_COPY_CONDITION_LABELS[l.conditionIn] ?? l.conditionIn}»`
                      : ''}
                  </small>
                </div>
                <span className="tag green">Restituito</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
