'use client';

import { ArchiveIcon, ArrowClockwiseIcon, HandIcon, WarningIcon } from '@phosphor-icons/react';
import {
  DuePreservationSchema,
  type Preservation,
  PreservationSchema,
  PreservationSettingsSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  formatDate,
  formatInstant,
  PRESERVATION_MODE_LABELS,
  PRESERVATION_STATUS_LABELS,
  todayIso,
} from '@/lib/format';

/** How far back the block looks: a month of registers. */
const DAYS_BACK = 31;

function daysBefore(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
}

/** SHA-256 of a file, in hex, computed in the browser: the file never leaves it. */
async function sha256Of(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** What the dialog records: a day never sent, or a delivery to send again by hand. */
type ByHand = { date: string; retryOf: string | null };

/**
 * The daily register of protocol sent to preservation (PROT-1): the days still to send, with
 * their deadline, and the deliveries of the last month with their outcome. As the school chose,
 * the registro sends it to the conservatore, or the office records the package it delivered by
 * hand on the conservatore's portal (always possible, when the service is down).
 */
export function PreservationBlock() {
  const { call } = useSession();
  const toast = useToast();
  const [byHand, setByHand] = useState<ByHand | null>(null);
  const today = todayIso();
  const from = daysBefore(today, DAYS_BACK);
  const { data, error, reload } = useLoad(async () => {
    const [settings, due, sent] = await Promise.all([
      call('/school/preservation-settings', { schema: PreservationSettingsSchema }),
      call(`/protocol/preservations/due?from=${from}&to=${today}`, {
        schema: z.array(DuePreservationSchema),
      }),
      call(`/protocol/preservations?from=${from}&to=${today}`, {
        schema: z.array(PreservationSchema),
      }),
    ]);
    return { settings, due, sent };
  }, [call, from, today]);

  async function send(date: string, retryOf: string | null) {
    let outcome: Preservation | null = null;
    // The API answers 201 also when the conservatore refused: only `sent` is preserved.
    const ok = await toast.run(async () => {
      outcome = await (retryOf
        ? call(`/protocol/preservations/${retryOf}/retry`, {
            method: 'POST',
            body: {},
            schema: PreservationSchema,
          })
        : call('/protocol/preservations', {
            method: 'POST',
            body: { date },
            schema: PreservationSchema,
          }));
      if (outcome.status === 'failed')
        throw new Error(
          `Il conservatore ha rifiutato il registro: ${outcome.failureReason ?? 'nessun motivo indicato'}. Correggi e invialo di nuovo.`,
        );
    }, 'Registro inviato al conservatore');
    if (ok && (outcome as Preservation | null)?.status === 'pending')
      toast.ok('Invio in corso: il conservatore non ha ancora risposto.');
    void reload();
    return ok;
  }

  if (error)
    return (
      <Block title="Conservazione">
        <ErrorNote error={error} retry={reload} />
      </Block>
    );
  if (!data)
    return (
      <Block title="Conservazione">
        <Loading rows={3} />
      </Block>
    );
  const service = data.settings.mode === 'service';
  // Only a refused delivery is sent again; a pending one is still waiting for its answer.
  const previousOf = new Map(
    data.sent.filter((p) => p.status !== 'sent').map((p) => [p.date, p] as const),
  );
  const overdue = data.due.filter((d) => d.overdue).length;

  return (
    <Block
      title="Conservazione"
      hint={`${PRESERVATION_MODE_LABELS[data.settings.mode] ?? data.settings.mode}: entro ${data.settings.deadlineWorkingDays} giorni lavorativi`}
    >
      {overdue > 0 ? (
        <div className="callout" style={{ marginTop: 12 }}>
          <WarningIcon aria-hidden="true" />
          <div style={{ flex: 1 }}>
            {overdue === 1
              ? 'Un registro giornaliero è oltre la scadenza: invialo ora.'
              : `${overdue} registri giornalieri sono oltre la scadenza: inviali ora.`}
          </div>
        </div>
      ) : null}
      <h3 className="label" style={{ marginTop: 12 }}>
        Da inviare
      </h3>
      {data.due.length === 0 ? (
        <Empty title="Nessun registro da inviare.">
          I registri dell’ultimo mese sono conservati. Quello di oggi si invia da domani.
        </Empty>
      ) : (
        <Scroll>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Giorno</th>
                <th scope="col">Registrazioni</th>
                <th scope="col">Scadenza</th>
                <th scope="col" className="r">
                  Azioni
                </th>
              </tr>
            </thead>
            <tbody>
              {data.due.map((d) => {
                const earlier = previousOf.get(d.date) ?? null;
                const previous = earlier?.status === 'failed' ? earlier : null;
                const inFlight = earlier?.status === 'pending';
                return (
                  <tr key={d.date}>
                    <th scope="row">
                      {formatDate(d.date)}
                      {previous?.failureReason ? (
                        <div className="label">Rifiutato: {previous.failureReason}</div>
                      ) : null}
                      {inFlight ? (
                        <div className="label">In attesa della risposta del conservatore</div>
                      ) : null}
                    </th>
                    <td className="num">{d.entryCount}</td>
                    <td>
                      {formatDate(d.deadline)}{' '}
                      {d.overdue ? <span className="tag red">Scaduto</span> : null}
                    </td>
                    <td className="r" style={{ whiteSpace: 'nowrap' }}>
                      {service && !inFlight ? (
                        <button
                          type="button"
                          className="btn small"
                          aria-label={`${previous ? 'Invia di nuovo' : 'Invia'} il registro del ${formatDate(d.date)}`}
                          onClick={() => void send(d.date, previous?.id ?? null)}
                        >
                          {previous ? (
                            <ArrowClockwiseIcon aria-hidden="true" />
                          ) : (
                            <ArchiveIcon aria-hidden="true" />
                          )}{' '}
                          {previous ? 'Invia di nuovo' : 'Invia'}
                        </button>
                      ) : null}{' '}
                      <button
                        type="button"
                        className={service ? 'btn small ghost' : 'btn small'}
                        aria-label={`Versato a mano: il registro del ${formatDate(d.date)}`}
                        disabled={inFlight}
                        onClick={() => setByHand({ date: d.date, retryOf: previous?.id ?? null })}
                      >
                        <HandIcon aria-hidden="true" /> Versato a mano
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Scroll>
      )}
      <h3 className="label" style={{ marginTop: 16 }}>
        Invii dell’ultimo mese
      </h3>
      {data.sent.length === 0 ? (
        <Empty title="Nessun invio nell’ultimo mese.">
          Invia il registro di un giorno passato da «Da inviare».
        </Empty>
      ) : (
        <Scroll>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Giorno</th>
                <th scope="col">Esito</th>
                <th scope="col">Pacchetto</th>
                <th scope="col">Impronta SHA-256</th>
              </tr>
            </thead>
            <tbody>
              {[...data.sent].reverse().map((p: Preservation) => (
                <tr key={p.id}>
                  <th scope="row">
                    {formatDate(p.date)}
                    <div className="label">
                      {p.entryCount} registrazioni · {p.channel === 'manual' ? 'a mano' : p.channel}
                    </div>
                  </th>
                  <td>
                    <span
                      className={`tag ${p.status === 'sent' ? 'green' : p.status === 'failed' ? 'red' : 'amber'}`}
                    >
                      {PRESERVATION_STATUS_LABELS[p.status] ?? p.status}
                    </span>
                    {p.sentAt ? <div className="label">{formatInstant(p.sentAt)}</div> : null}
                  </td>
                  <td className="num">{p.packageId ?? '—'}</td>
                  <td>
                    <code title={p.sha256}>{p.sha256.slice(0, 16)}…</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}
      {byHand ? (
        <Dialog
          title={`Versamento a mano del ${formatDate(byHand.date)}`}
          onClose={() => setByHand(null)}
        >
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const packageId = String(form.get('packageId')).trim();
              const file = form.get('file');
              const ok = await toast.run(async () => {
                if (!(file instanceof File) || file.size === 0)
                  throw new Error('Scegli il file che hai caricato sul portale del conservatore.');
                // The registro records the fingerprint of the file delivered; the API checks it is
                // the register of that day.
                const sha256 = await sha256Of(file);
                await (byHand.retryOf
                  ? call(`/protocol/preservations/${byHand.retryOf}/retry`, {
                      method: 'POST',
                      body: { packageId, sha256 },
                    })
                  : call('/protocol/preservations', {
                      method: 'POST',
                      body: { date: byHand.date, packageId, sha256 },
                    }));
              }, 'Versamento registrato');
              if (ok) {
                setByHand(null);
                void reload();
              }
            }}
          >
            <p className="label">
              Scarica il CSV da «Registro giornaliero», caricalo sul portale del conservatore, poi
              scegli qui lo stesso file e scrivi l’identificativo del pacchetto (o il numero della
              ricevuta) che ti ha dato. Il registro conserva l’impronta del file versato.
            </p>
            <label className="field">
              File versato al conservatore
              <input name="file" type="file" accept=".csv,text/csv" required />
            </label>
            <label className="field">
              Identificativo del pacchetto
              <input name="packageId" required minLength={1} maxLength={200} />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra il versamento
            </button>
          </form>
        </Dialog>
      ) : null}
    </Block>
  );
}
