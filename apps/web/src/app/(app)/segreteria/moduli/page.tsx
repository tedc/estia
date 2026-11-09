'use client';

import {
  type ConsentFormSummary,
  ConsentFormSummarySchema,
  type ConsentStatus,
  ConsentStatusSchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { fileOf, uploadAttachment } from '@/components/attachments';
import { printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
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
import { ConsentChannelBlock } from './consent-channel-block';
import { ConsentSlips } from './consent-slips';
import { PaperAnswerDialog } from './paper-answer-dialog';

type View = 'open' | 'withdrawn' | 'all';

const ANSWER_LABELS: Record<string, [label: string, tone: string]> = {
  accepted: ['Accettato', 'green'],
  refused: ['Rifiutato', 'red'],
};

/**
 * Forms and consents of the school: authorisations, photo releases, participations, with how
 * the answers stand. A form is never deleted: a withdrawn one stays, marked as withdrawn. Between
 * paper and register (HYB-2): the office prints the form with a slip per student and records the
 * slips signed and handed back; the school chooses which forms it takes.
 */
export default function ModuliPage() {
  const { call, school, className } = useSession();
  const [view, setView] = useState<View>('open');
  const [open, setOpen] = useState<ConsentFormSummary | null>(null);
  const [printing, setPrinting] = useState<ConsentStatus | null>(null);
  useEffect(() => {
    if (printing) printSheet();
  }, [printing]);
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
      <ConsentChannelBlock onChanged={() => void reload()} />
      {open ? (
        <StatusDialog
          form={open}
          onClose={() => setOpen(null)}
          onChanged={() => void reload()}
          onPrint={(status) => setPrinting({ ...status })}
        />
      ) : null}
      {printing ? (
        <ConsentSlips
          school={school.schoolName}
          form={printing.form}
          students={printing.students
            .filter((st) => !st.answer)
            .map((st) => ({
              requestId: st.requestId,
              givenName: st.givenName,
              familyName: st.familyName,
              className: st.classGroupId ? className(st.classGroupId) : null,
            }))
            .sort(
              (a, b) =>
                (a.className ?? '').localeCompare(b.className ?? '', 'it') ||
                a.familyName.localeCompare(b.familyName, 'it'),
            )}
        />
      ) : null}
    </>
  );
}

type StatusRow = ConsentStatus['students'][number];

/** Who answered, and where: in the register by the family or the student, or on the slip. */
function answeredText(s: StatusRow): string {
  if (!s.respondedAt) return '';
  const on = formatDate(s.respondedAt.slice(0, 10));
  if (s.respondentRole === 'paper') {
    const p = s.paperAnswer;
    if (!p) return ` sul tagliando, registrato il ${on}`;
    const who =
      p.signer === 'self'
        ? ' dallo studente'
        : p.guardianNames.length
          ? ` da ${p.guardianNames.join(' e ')}`
          : '';
    return ` sul tagliando firmato${who} il ${formatDate(p.signedOn)}`;
  }
  return ` ${s.respondentRole === 'self' ? 'dallo studente' : 'dalla famiglia'} il ${on}`;
}

/** Who answered what: the tally by class, then every student with the answer and its date. */
function StatusDialog({
  form,
  onClose,
  onChanged,
  onPrint,
}: {
  form: ConsentFormSummary;
  onClose: () => void;
  onChanged: () => void;
  onPrint: (status: ConsentStatus) => void;
}) {
  const { call, className, can } = useSession();
  const toast = useToast();
  const [recording, setRecording] = useState<StatusRow | null>(null);
  const [cancelling, setCancelling] = useState<StatusRow | null>(null);
  const [scanning, setScanning] = useState<StatusRow | null>(null);
  const { data, error, reload } = useLoad(
    () => call(`/consent-forms/${form.id}/status`, { schema: ConsentStatusSchema }),
    [call, form.id],
  );
  const changed = () => {
    void reload();
    onChanged();
  };
  // The school takes the slips on paper (HYB-2); the office prints and records them.
  const paper = data?.answerChannel !== 'register';
  const office = can.office && !form.cancellation;
  const pending = data ? data.students.filter((s) => !s.answer).length : 0;
  return (
    <Dialog title={form.title} onClose={onClose} wide>
      {error ? (
        <ErrorNote error={error} retry={reload} />
      ) : !data ? (
        <Loading rows={4} />
      ) : (
        <>
          {office && paper ? (
            <div className="actions" style={{ marginBottom: 12 }}>
              <button
                type="button"
                className="btn line small"
                disabled={pending === 0}
                onClick={() => onPrint(data)}
              >
                Stampa i tagliandi ({pending})
              </button>
              <span className="label">
                Un foglio per ogni studente ancora senza risposta, con il tagliando da firmare
                {form.allGuardians ? ' da entrambi i genitori' : ''}.
              </span>
            </div>
          ) : null}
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
                  {office ? (
                    <th scope="col" className="r">
                      Su carta
                    </th>
                  ) : null}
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
                              <span className="muted">{answeredText(s)}</span>
                            </>
                          ) : (
                            <span className="tag amber">In attesa</span>
                          )}
                        </td>
                        {office ? (
                          <td className="r">
                            {s.paperAnswer ? (
                              <span className="actions" style={{ justifyContent: 'flex-end' }}>
                                <button
                                  type="button"
                                  className="btn small ghost"
                                  aria-label={`Allega la scansione del tagliando di ${s.givenName} ${s.familyName}`}
                                  onClick={() => setScanning(s)}
                                >
                                  Scansione
                                </button>
                                <button
                                  type="button"
                                  className="btn small ghost"
                                  aria-label={`Annulla il tagliando di ${s.givenName} ${s.familyName}`}
                                  onClick={() => setCancelling(s)}
                                >
                                  Annulla
                                </button>
                              </span>
                            ) : !s.answer && paper ? (
                              <button
                                type="button"
                                className="btn small line"
                                aria-label={`Registra il tagliando di ${s.givenName} ${s.familyName}`}
                                onClick={() => setRecording(s)}
                              >
                                Registra il tagliando
                              </button>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </Scroll>
        </>
      )}
      {recording ? (
        <PaperAnswerDialog
          requestId={recording.requestId}
          studentName={`${recording.givenName} ${recording.familyName}`}
          onClose={() => setRecording(null)}
          onDone={() => {
            setRecording(null);
            changed();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={`Annulla il tagliando di ${cancelling.givenName} ${cancelling.familyName}`}
          hint="La risposta registrata dal tagliando si annulla con il motivo e resta nello storico."
          confirm="Annulla il tagliando"
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () =>
                call(`/consent-requests/${cancelling.requestId}/paper-answer/cancel`, {
                  method: 'POST',
                  body: { reason },
                }),
              'Tagliando annullato',
            );
            if (ok) {
              setCancelling(null);
              changed();
            }
          }}
        />
      ) : null}
      {scanning?.paperAnswer ? (
        <Dialog
          title={`Scansione del tagliando di ${scanning.givenName} ${scanning.familyName}`}
          onClose={() => setScanning(null)}
        >
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const file = fileOf(new FormData(e.currentTarget));
              const paperId = scanning.paperAnswer?.id;
              if (!file || !paperId) return;
              const ok = await toast.run(
                () => uploadAttachment(call, 'consent_paper_answer', paperId, file),
                'Scansione allegata',
              );
              if (ok) setScanning(null);
            }}
          >
            <p className="label">Facoltativa: la vede solo la segreteria.</p>
            <label className="field">
              Tagliando firmato (PDF o immagine)
              <input type="file" name="file" required />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Allega
            </button>
          </form>
        </Dialog>
      ) : null}
    </Dialog>
  );
}
