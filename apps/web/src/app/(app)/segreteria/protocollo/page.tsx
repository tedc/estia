'use client';

import { FileCodeIcon } from '@phosphor-icons/react';
import {
  AttachmentSchema,
  PROTOCOL_DIRECTIONS,
  type ProtocolEntry,
  ProtocolEntrySchema,
  RegisteredProtocolEntrySchema,
  TitolarioClassSchema,
} from '@registro/contracts';
import { focusWhenReady } from '@registro/ui/focus';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import {
  Block,
  ConfirmDialog,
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
import { formatDate, formatInstant, PROTOCOL_DIRECTION_LABELS, todayIso } from '@/lib/format';
import { EmergencyBlock } from './emergency-block';
import { PreservationBlock } from './preservation-block';
import { SegnaturaSettingsBlock } from './segnatura-settings-block';

type Direction = (typeof PROTOCOL_DIRECTIONS)[number] | 'all';

/**
 * The protocol register (DPR 445/2000): one number per year for every document in, out or
 * internal, with the fingerprint of the document; nothing changes after registration, an entry
 * is only annulled with reason and authorisation.
 */
export default function ProtocolPage() {
  const { call, can, download } = useSession();
  const toast = useToast();
  const thisYear = Number(todayIso().slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [direction, setDirection] = useState<Direction>('all');
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<'register' | 'titolario' | 'daily' | null>(null);
  const [cancelling, setCancelling] = useState<ProtocolEntry | null>(null);
  const mayCancel = can.has('protocol.cancel');
  const { data, error, reload } = useLoad(async () => {
    const [entries, classes] = await Promise.all([
      call(`/protocol/entries?year=${year}`, { schema: z.array(ProtocolEntrySchema) }),
      call('/protocol/classes', { schema: z.array(TitolarioClassSchema) }),
    ]);
    return { entries, classes };
  }, [call, year]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.entries ?? [])
      .filter((e) => direction === 'all' || e.direction === direction)
      .filter(
        (e) =>
          !q ||
          [e.subject, e.correspondent, e.signature, e.classificationCode]
            .join(' ')
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) => b.number - a.number);
  }, [data, direction, query]);

  /** The registered document: the attachment cited, or the one attached with its fingerprint. */
  async function saveDocument(e: ProtocolEntry) {
    let id = e.documentAttachmentId;
    if (!id) {
      const files = await call(`/attachments?ownerKind=protocol_entry&ownerId=${e.id}`, {
        schema: z.array(AttachmentSchema),
      });
      id = files.find((f) => !f.cancellation && f.sha256 === e.documentSha256)?.id ?? null;
    }
    if (!id) throw new Error('Il file non è allegato: il protocollo ne conserva solo l’impronta.');
    await download(`/attachments/${id}/content`, `protocollo-${e.number}-${e.year}`);
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const activeClasses = data.classes.filter((c) => !c.cancellation);
  const today = todayIso();
  const todayCount = data.entries.filter((e) => e.registeredAt.startsWith(today)).length;

  return (
    <>
      <PageHead
        title="Protocollo"
        subtitle="Registro informatico: numero progressivo dell’anno, impronta del documento, nessuna modifica dopo la registrazione"
        aside={
          <div className="actions">
            <div className="stats">
              <Stat label={`Registrati nel ${year}`} value={data.entries.length} />
              <Stat label="Oggi" value={todayCount} />
            </div>
            <button type="button" className="btn line" onClick={() => setDialog('daily')}>
              Registro giornaliero
            </button>
            <button type="button" className="btn line" onClick={() => setDialog('titolario')}>
              Titolario
            </button>
            <button
              type="button"
              className="btn"
              disabled={activeClasses.length === 0}
              onClick={() => setDialog('register')}
            >
              Registra un documento
            </button>
          </div>
        }
      />
      {activeClasses.length === 0 ? (
        <div className="callout" style={{ marginTop: 20 }}>
          <div style={{ flex: 1 }}>
            Per registrare un documento serve il titolario di classificazione.{' '}
            {mayCancel
              ? 'Carica quello predefinito per le scuole e poi adattalo.'
              : 'Lo caricano il dirigente o il DSGA, responsabili del protocollo.'}
          </div>
          {mayCancel ? (
            <button
              type="button"
              className="btn small"
              onClick={async () => {
                if (
                  await toast.run(
                    () => call('/protocol/classes/defaults', { method: 'POST', body: {} }),
                    'Titolario caricato',
                  )
                )
                  void reload();
              }}
            >
              Carica il titolario
            </button>
          ) : null}
        </div>
      ) : null}

      <EmergencyBlock classes={activeClasses} onCarried={() => void reload()} />

      <Block
        title="Documenti"
        hint={`${shown.length} di ${data.entries.length} documenti`}
        liveHint
        action={
          <SelectField
            label="Anno"
            className="compact inline-label"
            value={String(year)}
            onChange={(v) => setYear(Number(v))}
            options={[thisYear, thisYear - 1, thisYear - 2].map(
              (y) => [String(y), String(y)] as const,
            )}
          />
        }
      >
        <div className="actions" style={{ marginTop: 12 }}>
          <label className="field" style={{ flex: '1 1 260px' }}>
            <span className="sr-only">Cerca</span>
            <input
              type="search"
              placeholder="Cerca per oggetto, corrispondente, numero o classificazione"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <Segmented
            label="Direzione"
            value={direction}
            onChange={setDirection}
            options={[
              ['all', 'Tutti'],
              ...PROTOCOL_DIRECTIONS.map((d) => [d, PROTOCOL_DIRECTION_LABELS[d] ?? d] as const),
            ]}
          />
        </div>
        {shown.length === 0 ? (
          <Empty
            title={
              data.entries.length === 0
                ? 'Nessun documento registrato.'
                : 'Nessun documento trovato.'
            }
          >
            {data.entries.length === 0
              ? 'Registra il primo documento con «Registra un documento».'
              : 'Cambia la ricerca o la direzione.'}
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Numero</th>
                  <th scope="col">Direzione</th>
                  <th scope="col">Corrispondente</th>
                  <th scope="col">Oggetto</th>
                  <th scope="col">Classificazione</th>
                  <th scope="col" className="r">
                    Documento
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id} className={e.cancellation ? 'cancelled' : undefined}>
                    <th scope="row" className="num" style={{ whiteSpace: 'nowrap' }}>
                      {e.signature}
                      <div className="label">{formatInstant(e.registeredAt)}</div>
                      {e.emergencySignature ? (
                        <div className="label">In emergenza {e.emergencySignature}</div>
                      ) : null}
                      {e.segnatura ? (
                        <div className="label" style={{ whiteSpace: 'normal' }}>
                          Segnatura: {e.segnatura}
                        </div>
                      ) : null}
                    </th>
                    <td>
                      <span className="tag">{PROTOCOL_DIRECTION_LABELS[e.direction]}</span>
                    </td>
                    <td>
                      {e.correspondent}
                      {e.senderReference ? (
                        <div className="label">
                          Suo prot. {e.senderReference}
                          {e.senderDate ? ` del ${formatDate(e.senderDate)}` : ''}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <span style={e.cancellation ? { textDecoration: 'line-through' } : undefined}>
                        {e.subject}
                      </span>
                      {e.cancellation ? (
                        <div className="label">
                          Annullato: {e.cancellation.reason}
                          {e.cancellationAuthorization ? ` (${e.cancellationAuthorization})` : ''}
                        </div>
                      ) : (
                        <div className="label">Registrato da {e.registeredByName}</div>
                      )}
                    </td>
                    <td>
                      {e.classificationCode}
                      <div className="label">{e.classificationTitle}</div>
                    </td>
                    <td className="r" style={{ whiteSpace: 'nowrap' }}>
                      {e.documentAttachmentId || e.documentSha256 ? (
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Scarica il documento ${e.signature}`}
                          title={e.documentSha256 ? `SHA-256 ${e.documentSha256}` : undefined}
                          onClick={() => void saveDocument(e).catch(toast.error)}
                        >
                          Scarica
                        </button>
                      ) : (
                        <span className="label">Senza documento</span>
                      )}
                      {e.segnatura ? (
                        <>
                          {' '}
                          <button
                            type="button"
                            className="btn small ghost"
                            aria-label={`Scarica il Segnatura.xml della registrazione ${e.signature}`}
                            title="Segnatura.xml (Linee guida AgID, allegato 6)"
                            onClick={() =>
                              void download(
                                `/protocol/entries/${e.id}/segnatura.xml`,
                                `segnatura-${e.year}-${e.number}.xml`,
                              ).catch(toast.error)
                            }
                          >
                            <FileCodeIcon aria-hidden /> XML
                          </button>
                        </>
                      ) : null}
                      {mayCancel && !e.cancellation ? (
                        <>
                          {' '}
                          <button
                            type="button"
                            className="btn small ghost"
                            aria-label={`Annulla la registrazione ${e.signature}`}
                            onClick={() => setCancelling(e)}
                          >
                            Annulla
                          </button>
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
      </Block>
      <PreservationBlock />

      <SegnaturaSettingsBlock mayChange={mayCancel} />

      {dialog === 'register' ? (
        <RegisterDialog
          classes={activeClasses}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            void reload();
          }}
        />
      ) : null}
      {dialog === 'titolario' ? (
        <TitolarioDialog
          classes={data.classes}
          onClose={() => setDialog(null)}
          onChanged={() => void reload()}
        />
      ) : null}
      {dialog === 'daily' ? (
        <Dialog title="Registro giornaliero" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const date = String(new FormData(e.currentTarget).get('date'));
              void download(
                `/protocol/daily-register?date=${date}&format=csv`,
                `registro-protocollo-${date}.csv`,
              )
                .then(() => setDialog(null))
                .catch(toast.error);
            }}
          >
            <p className="label">
              L’elenco dei documenti registrati in un giorno, in CSV, con la sua impronta: va
              conservato entro la giornata lavorativa successiva (vedi «Conservazione»).
            </p>
            <DateField label="Giorno" name="date" defaultValue={today} max={today} required />
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Scarica il CSV
            </button>
          </form>
        </Dialog>
      ) : null}
      {cancelling ? (
        <Dialog
          title={`Annulla la registrazione ${cancelling.signature}`}
          onClose={() => setCancelling(null)}
        >
          <form
            className="form"
            onSubmit={async (ev) => {
              ev.preventDefault();
              const f = new FormData(ev.currentTarget);
              const ok = await toast.run(
                () =>
                  call(`/protocol/entries/${cancelling.id}/cancel`, {
                    method: 'POST',
                    body: {
                      reason: String(f.get('reason')).trim(),
                      authorization: String(f.get('authorization')).trim(),
                    },
                  }),
                'Registrazione annullata: resta nel registro con il motivo',
              );
              if (ok) {
                setCancelling(null);
                void reload();
              }
            }}
          >
            <p className="label">
              Il numero non si riusa e la registrazione resta leggibile, barrata, con il motivo e
              l’autorizzazione (DPR 445/2000, art. 54).
            </p>
            <label className="field">
              Motivo
              <input name="reason" required minLength={3} maxLength={500} />
            </label>
            <label className="field">
              Autorizzazione (provvedimento del responsabile)
              <input name="authorization" required minLength={3} maxLength={300} />
            </label>
            <button type="submit" className="btn danger" style={{ width: 'fit-content' }}>
              Annulla la registrazione
            </button>
          </form>
        </Dialog>
      ) : null}
    </>
  );
}

type TitolarioClass = z.infer<typeof TitolarioClassSchema>;

function RegisterDialog({
  classes,
  onClose,
  onDone,
}: {
  classes: TitolarioClass[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [dir, setDir] = useState<(typeof PROTOCOL_DIRECTIONS)[number]>('incoming');
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title="Registra un documento" wide onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const file = f.get('file');
          const document = file instanceof File && file.size > 0 ? file : null;
          const opt = (k: string) => {
            const v = String(f.get(k) ?? '').trim();
            return v ? { [k]: v } : {};
          };
          setBusy(true);
          let signature = '';
          const ok = await toast.run(async () => {
            const entry = await call('/protocol/entries', {
              method: 'POST',
              schema: RegisteredProtocolEntrySchema,
              body: {
                direction: dir,
                correspondent: String(f.get('correspondent')).trim(),
                subject: String(f.get('subject')).trim(),
                classId: String(f.get('classId')),
                ...(dir === 'incoming' ? { ...opt('senderReference'), ...opt('senderDate') } : {}),
                ...(document ? { documentSha256: await sha256Of(document) } : {}),
              },
            });
            signature = entry.segnatura
              ? `${entry.signature}, segnatura ${entry.segnatura}`
              : entry.signature;
            if (document)
              await call(
                `/attachments?ownerKind=protocol_entry&ownerId=${entry.id}&filename=${encodeURIComponent(document.name)}`,
                { method: 'POST', file: document },
              );
          }, 'Documento registrato');
          setBusy(false);
          if (ok) {
            toast.ok(`Registrato con il numero ${signature}`);
            onDone();
          }
        }}
      >
        <Segmented
          label="Direzione"
          value={dir}
          onChange={setDir}
          options={PROTOCOL_DIRECTIONS.map((d) => [d, PROTOCOL_DIRECTION_LABELS[d] ?? d] as const)}
        />
        <div className="form-row">
          <label className="field">
            {dir === 'incoming' ? 'Mittente' : 'Destinatario'}
            <input name="correspondent" required minLength={2} maxLength={500} />
          </label>
          <SelectField
            label="Classificazione"
            name="classId"
            required
            options={classes.map((c) => [c.id, `${c.code} ${c.title}`] as const)}
          />
        </div>
        <label className="field">
          Oggetto
          <input name="subject" required minLength={3} maxLength={1000} />
        </label>
        {dir === 'incoming' ? (
          <div className="form-row">
            <label className="field">
              Protocollo del mittente (facoltativo)
              <input name="senderReference" maxLength={100} />
            </label>
            <DateField label="Data del protocollo del mittente" name="senderDate" />
          </div>
        ) : null}
        <label className="field">
          Documento (facoltativo: se lo alleghi, se ne registra l’impronta)
          <input type="file" name="file" />
        </label>
        <p className="label">
          Dopo la registrazione oggetto, corrispondente e documento non cambiano più.
        </p>
        <button
          type="submit"
          className="btn accent"
          style={{ width: 'fit-content' }}
          disabled={busy}
        >
          {busy ? 'Registro…' : 'Registra e dai il numero'}
        </button>
      </form>
    </Dialog>
  );
}

function TitolarioDialog({
  classes,
  onClose,
  onChanged,
}: {
  classes: TitolarioClass[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { call, can } = useSession();
  const toast = useToast();
  const mayKeep = can.has('protocol.cancel');
  const [retiring, setRetiring] = useState<TitolarioClass | null>(null);
  const sorted = [...classes].sort((a, b) => a.code.localeCompare(b.code, 'it', { numeric: true }));
  return (
    <Dialog title="Titolario di classificazione" wide onClose={onClose}>
      {mayKeep ? (
        <form
          className="form-row"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            const ok = await toast.run(
              () =>
                call('/protocol/classes', {
                  method: 'POST',
                  body: {
                    code: String(f.get('code')).trim(),
                    title: String(f.get('title')).trim(),
                  },
                }),
              'Voce aggiunta',
            );
            if (ok) {
              form.reset();
              onChanged();
            }
          }}
        >
          <label className="field" style={{ flex: '0 1 120px' }}>
            Codice
            <input name="code" required placeholder="II.10" />
          </label>
          <label className="field">
            Titolo
            <input name="title" required minLength={2} maxLength={300} />
          </label>
          <button type="submit" className="btn line" style={{ alignSelf: 'end' }}>
            Aggiungi
          </button>
        </form>
      ) : (
        <p className="label">Il titolario lo tengono il dirigente e il DSGA.</p>
      )}
      <Scroll style={{ maxHeight: 360, marginTop: 12 }}>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Codice</th>
              <th scope="col">Titolo</th>
              {mayKeep ? (
                <th scope="col" className="r">
                  Azioni
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {sorted.map((c) => (
              <tr key={c.id} className={c.cancellation ? 'cancelled' : undefined}>
                <th scope="row" className="num" data-titolario={c.id} tabIndex={-1}>
                  {c.code}
                </th>
                <td>
                  {c.title}
                  {c.cancellation ? (
                    <div className="label">Ritirata: {c.cancellation.reason}</div>
                  ) : null}
                </td>
                {mayKeep ? (
                  <td className="r">
                    {!c.cancellation ? (
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Ritira la voce ${c.code}`}
                        onClick={() => setRetiring(c)}
                      >
                        Ritira
                      </button>
                    ) : null}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      {retiring ? (
        <ConfirmDialog
          title={`Ritira la voce ${retiring.code}`}
          confirm="Ritira la voce"
          danger
          onClose={() => setRetiring(null)}
          onConfirm={async () => {
            if (
              await toast.run(
                () =>
                  call(`/protocol/classes/${retiring.id}/retire`, {
                    method: 'POST',
                    body: { reason: 'Ritirata dal titolario' },
                  }),
                'Voce ritirata: i documenti già classificati la conservano',
              )
            ) {
              const id = retiring.id;
              setRetiring(null);
              onChanged();
              // The «Ritira» button goes away: focus stays on the row of the retired voice.
              focusWhenReady(() =>
                document.querySelector<HTMLElement>(`th[data-titolario="${id}"]`),
              );
            }
          }}
        >
          <p>
            «{retiring.code} {retiring.title}» non si usa più per classificare i documenti nuovi. I
            documenti già classificati la conservano, e la voce resta nel titolario come ritirata.
          </p>
        </ConfirmDialog>
      ) : null}
    </Dialog>
  );
}
