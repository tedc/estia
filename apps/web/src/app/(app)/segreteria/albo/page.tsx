'use client';

import {
  type Notice,
  NoticeSchema,
  ProtocolEntrySchema,
  PUBLIC_NOTICE_KINDS,
  PublishedNoticeSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { fileOf, saveDocument, uploadAttachment } from '@/components/attachments';
import { PublicLink } from '@/components/public-link';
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
import { sha256Of } from '@/lib/api';
import { formatDate, NOTICE_KIND_LABELS, NOTICE_STATUS_LABELS, todayIso } from '@/lib/format';

type View = 'published' | 'scheduled' | 'archived' | 'all';
const STATUS_TONE: Record<string, string> = {
  published: 'green',
  scheduled: 'accent',
  archived: '',
  cancelled: 'red',
};

/**
 * Albo online: acts published for a period (numbered per year), then kept in the historical
 * archive; an act is never deleted, it is annulled with a reason and stays marked as annulled.
 */
export default function AlboPage() {
  const { call, can, download } = useSession();
  const toast = useToast();
  const thisYear = Number(todayIso().slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [view, setView] = useState<View>('published');
  const [publishing, setPublishing] = useState(false);
  const [cancelling, setCancelling] = useState<Notice | null>(null);
  const mayPublish = can.has('albo.publish');
  const mayCancel = can.has('albo.cancel');
  const { data, error, reload } = useLoad(
    () => call(`/albo/notices?year=${year}`, { schema: z.array(NoticeSchema) }),
    [call, year],
  );

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const count = (s: string) => data.filter((n) => n.status === s).length;
  const shown = data
    .filter((n) => view === 'all' || n.status === view)
    .sort((a, b) => b.number - a.number);

  return (
    <>
      <PageHead
        title="Albo online"
        subtitle="Atti pubblicati per il periodo di legge, poi nell’archivio storico; si annullano, non si cancellano"
        aside={
          <div className="actions">
            <div className="stats">
              <Stat label="In pubblicazione" value={count('published')} />
              <Stat label="Programmati" value={count('scheduled')} />
              <Stat label="In archivio" value={count('archived')} />
            </div>
            {mayPublish ? (
              <button type="button" className="btn" onClick={() => setPublishing(true)}>
                Pubblica un atto
              </button>
            ) : null}
          </div>
        }
      />
      <PublicLink page="albo" />
      <Block
        title="Atti"
        hint={`${shown.length} di ${data.length}`}
        action={
          <label className="label actions">
            Anno
            <select
              className="input small"
              style={{ width: 'auto' }}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
            >
              {[thisYear, thisYear - 1, thisYear - 2].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>
        }
      >
        <div style={{ marginTop: 12 }}>
          <Segmented
            label="Quali atti"
            value={view}
            onChange={setView}
            options={[
              ['published', 'In pubblicazione'],
              ['scheduled', 'Programmati'],
              ['archived', 'Archivio storico'],
              ['all', 'Tutti'],
            ]}
          />
        </div>
        {shown.length === 0 ? (
          <Empty title="Nessun atto qui.">
            {data.length === 0
              ? mayPublish
                ? 'Pubblica il primo atto con «Pubblica un atto».'
                : 'Gli atti li pubblicano la segreteria e la presidenza.'
              : 'Scegli un’altra vista o un altro anno.'}
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Numero</th>
                  <th scope="col">Atto</th>
                  <th scope="col">Pubblicazione</th>
                  <th scope="col">Stato</th>
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((n) => (
                  <tr key={n.id} className={n.cancellation ? 'cancelled' : undefined}>
                    <th scope="row" className="num">
                      {n.signature}
                    </th>
                    <td>
                      {n.subject}
                      <div className="label">
                        {NOTICE_KIND_LABELS[n.kind]}, pubblicato da {n.publishedByName}
                        {n.cancellation ? `. Annullato: ${n.cancellation.reason}` : ''}
                      </div>
                    </td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>
                      dal {formatDate(n.publishedFrom)}
                      <br />
                      al {formatDate(n.publishedUntil)}
                    </td>
                    <td>
                      <span className={`tag ${STATUS_TONE[n.status] ?? ''}`}>
                        {NOTICE_STATUS_LABELS[n.status]}
                      </span>
                    </td>
                    <td className="r" style={{ whiteSpace: 'nowrap' }}>
                      {n.documentAttachmentId || n.documentSha256 ? (
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Scarica l’atto ${n.signature}`}
                          onClick={() =>
                            void saveDocument(
                              { call, download },
                              {
                                ownerKind: 'public_notice',
                                ownerId: n.id,
                                attachmentId: n.documentAttachmentId,
                                sha256: n.documentSha256,
                              },
                              `albo-${n.number}-${n.year}`,
                            ).catch(toast.error)
                          }
                        >
                          Scarica
                        </button>
                      ) : null}
                      {mayCancel && !n.cancellation ? (
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Annulla la pubblicazione ${n.signature}`}
                          onClick={() => setCancelling(n)}
                        >
                          Annulla
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
      </Block>

      {publishing ? (
        <PublishDialog
          year={year}
          onClose={() => setPublishing(false)}
          onDone={() => {
            setPublishing(false);
            setView('all');
            void reload();
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={`Annulla la pubblicazione ${cancelling.signature}`}
          hint="L’atto resta all’albo, segnato come annullato con il motivo."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/albo/notices/${cancelling.id}/cancel`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Pubblicazione annullata',
              )
            ) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

function PublishDialog({
  year,
  onClose,
  onDone,
}: {
  year: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { data: entries } = useLoad(
    () =>
      call(`/protocol/entries?year=${year}`, { schema: z.array(ProtocolEntrySchema) }).catch(
        () => [],
      ),
    [call, year],
  );
  return (
    <Dialog title="Pubblica un atto all’albo" wide onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const file = fileOf(f);
          const opt = (k: string) => {
            const v = String(f.get(k) ?? '').trim();
            return v ? { [k]: v } : {};
          };
          const days = String(f.get('days') ?? '');
          setBusy(true);
          let signature = '';
          const ok = await toast.run(async () => {
            const notice = await call('/albo/notices', {
              method: 'POST',
              schema: PublishedNoticeSchema,
              body: {
                kind: String(f.get('kind')),
                subject: String(f.get('subject')).trim(),
                ...opt('publishedFrom'),
                ...(days ? { days: Number(days) } : {}),
                ...opt('protocolEntryId'),
                ...(file ? { documentSha256: await sha256Of(file) } : {}),
              },
            });
            signature = notice.signature;
            if (file) await uploadAttachment(call, 'public_notice', notice.id, file);
          }, 'Atto pubblicato');
          setBusy(false);
          if (ok) {
            toast.ok(`Atto n. ${signature} pubblicato`);
            onDone();
          }
        }}
      >
        <div className="form-row">
          <label className="field">
            Tipo di atto
            <select name="kind">
              {PUBLIC_NOTICE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {NOTICE_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Protocollo (facoltativo)
            <select name="protocolEntryId" defaultValue="">
              <option value="">Nessuno</option>
              {(entries ?? [])
                .filter((x) => !x.cancellation)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.signature}: {x.subject}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <label className="field">
          Oggetto
          <input name="subject" required minLength={3} maxLength={1000} />
        </label>
        <div className="form-row">
          <label className="field">
            Pubblicato dal (vuoto = oggi)
            <input type="date" name="publishedFrom" min={todayIso()} />
          </label>
          <label className="field">
            Giorni di pubblicazione (vuoto = quelli previsti per il tipo)
            <input type="number" name="days" min={1} max={366} />
          </label>
        </div>
        <label className="field">
          Documento
          <input type="file" name="file" />
        </label>
        <p className="callout" style={{ margin: 0 }}>
          Prima di pubblicare oscura nel documento i dati personali non necessari: chi pubblica ne
          risponde (GDPR e linee guida del Garante).
        </p>
        <button
          type="submit"
          className="btn accent"
          style={{ width: 'fit-content' }}
          disabled={busy}
        >
          {busy ? 'Pubblico…' : 'Pubblica'}
        </button>
      </form>
    </Dialog>
  );
}
