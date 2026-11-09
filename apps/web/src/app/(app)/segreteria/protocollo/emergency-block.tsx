'use client';

import { WarningOctagonIcon } from '@phosphor-icons/react';
import {
  ClosedEmergencyRegisterSchema,
  EmergencyProtocolSettingsSchema,
  type EmergencyRegister,
  EmergencyRegisterSchema,
  PROTOCOL_DIRECTIONS,
  RegisteredEmergencyEntrySchema,
  type TitolarioClass,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField, TimeField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, Scroll, Segmented } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { sha256Of } from '@/lib/api';
import {
  formatInstant,
  nowClock,
  PROTOCOL_DIRECTION_LABELS,
  romeOffset,
  todayIso,
} from '@/lib/format';

/** The date and time of the two fields, as an instant in Italy («2026-10-20T09:15:00+02:00»). */
function instantOf(f: FormData, date: string, time: string): string {
  const day = String(f.get(date));
  return `${day}T${String(f.get(time))}:00${romeOffset(day)}`;
}

/**
 * The emergency register (DPR 445/2000, art. 63): when the protocol system cannot be used, who
 * the school chooses (the principal until then, «Parametri») opens it with the cause; the office
 * registers the documents with their emergency number and time; at the end of the interruption
 * it is closed, and every entry gets, in order, its number of the ordinary register.
 */
export function EmergencyBlock({
  classes,
  onCarried,
}: {
  classes: TitolarioClass[];
  onCarried: () => void;
}) {
  const { call, can } = useSession();
  const toast = useToast();
  const [dialog, setDialog] = useState<'open' | 'entry' | 'close' | null>(null);
  const { data, error, reload } = useLoad(
    () => call('/protocol/emergency-registers', { schema: z.array(EmergencyRegisterSchema) }),
    [call],
  );
  const settings = useLoad(
    () => call('/school/emergency-protocol-settings', { schema: EmergencyProtocolSettingsSchema }),
    [call],
  );
  // Who may open and close is a choice of the school; the API checks it, these show the buttons.
  const mayAuthorise = settings.data?.openers.some((r) => can.roles.includes(r)) ?? false;
  const open = data?.find((r) => r.endedAt === null) ?? null;

  return (
    <Block
      title="Registro di emergenza"
      hint="Quando il protocollo informatico non si può usare (DPR 445/2000, art. 63)"
      action={
        open ? (
          <div className="actions">
            <button
              type="button"
              className="btn small"
              disabled={classes.length === 0}
              onClick={() => setDialog('entry')}
            >
              Registra in emergenza
            </button>
            {mayAuthorise ? (
              <button type="button" className="btn small line" onClick={() => setDialog('close')}>
                Chiudi e riporta nel protocollo
              </button>
            ) : null}
          </div>
        ) : mayAuthorise ? (
          <button type="button" className="btn small line" onClick={() => setDialog('open')}>
            Apri il registro di emergenza
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : (
        <>
          {open ? (
            <div className="callout" role="status" style={{ marginTop: 12 }}>
              <WarningOctagonIcon aria-hidden size={20} />
              <div style={{ flex: 1 }}>
                Registro di emergenza n. {open.number}/{open.year} aperto dal{' '}
                {formatInstant(open.startedAt)} da {open.openedByName}: {open.reason}. Registra qui
                i documenti finché il protocollo non torna disponibile.
              </div>
            </div>
          ) : null}
          {data.length === 0 ? (
            <Empty title="Nessun registro di emergenza.">
              Se il protocollo informatico non si può usare, il responsabile del servizio apre il
              registro di emergenza con la causa dell’interruzione.
            </Empty>
          ) : (
            <Scroll>
              <table className="table" style={{ marginTop: 12 }}>
                <thead>
                  <tr>
                    <th scope="col">Registro</th>
                    <th scope="col">Interruzione</th>
                    <th scope="col">Documenti</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((r) => (
                    <RegisterRow key={r.id} register={r} />
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
        </>
      )}

      {dialog === 'open' ? (
        <Dialog title="Apri il registro di emergenza" onClose={() => setDialog(null)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const body = {
                startedAt: instantOf(f, 'startDate', 'startTime'),
                reason: String(f.get('reason')).trim(),
              };
              const ok = await toast.run(
                () => call('/protocol/emergency-registers', { method: 'POST', body }),
                'Registro di emergenza aperto',
              );
              if (ok) {
                setDialog(null);
                void reload();
              }
            }}
          >
            <p className="label">
              L’apertura è l’autorizzazione del responsabile del servizio: resta nel registro con la
              causa, la data e l’ora d’inizio dell’interruzione.
            </p>
            <div className="form-row">
              <DateField
                label="Inizio dell’interruzione"
                name="startDate"
                defaultValue={todayIso()}
                max={todayIso()}
                required
              />
              <TimeField label="Ora" name="startTime" defaultValue={nowClock()} required />
            </div>
            <label className="field">
              Causa
              <input name="reason" required minLength={3} maxLength={500} />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Apri il registro
            </button>
          </form>
        </Dialog>
      ) : null}

      {dialog === 'entry' && open ? (
        <EntryDialog
          register={open}
          classes={classes}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            void reload();
          }}
        />
      ) : null}

      {dialog === 'close' && open ? (
        <Dialog
          title={`Chiudi il registro di emergenza n. ${open.number}/${open.year}`}
          onClose={() => setDialog(null)}
        >
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              let count = 0;
              const ok = await toast.run(async () => {
                const closed = await call(`/protocol/emergency-registers/${open.id}/close`, {
                  method: 'POST',
                  schema: ClosedEmergencyRegisterSchema,
                  body: { endedAt: instantOf(f, 'endDate', 'endTime') },
                });
                count = closed.carried.length;
              }, 'Registro di emergenza chiuso');
              if (ok) {
                toast.ok(
                  count === 0
                    ? 'Nessun documento da riportare'
                    : `${count} documenti riportati nel protocollo, nello stesso ordine`,
                );
                setDialog(null);
                void reload();
                onCarried();
              }
            }}
          >
            <p className="label">
              Ogni documento registrato in emergenza riceve, nell’ordine, il numero successivo del
              protocollo ordinario, che conserva anche il numero di emergenza. Dopo la chiusura il
              registro non accetta altri documenti.
            </p>
            <div className="form-row">
              <DateField
                label="Fine dell’interruzione"
                name="endDate"
                defaultValue={todayIso()}
                max={todayIso()}
                required
              />
              <TimeField label="Ora" name="endTime" defaultValue={nowClock()} required />
            </div>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Chiudi e riporta
            </button>
          </form>
        </Dialog>
      ) : null}
    </Block>
  );
}

function RegisterRow({ register: r }: { register: EmergencyRegister }) {
  return (
    <tr>
      <th scope="row" className="num" style={{ whiteSpace: 'nowrap' }}>
        n. {r.number}/{r.year}
        <div className="label">
          {r.endedAt ? (
            <span className="tag">Chiuso</span>
          ) : (
            <span className="tag amber">Aperto</span>
          )}
        </div>
      </th>
      <td>
        {r.reason}
        <div className="label">
          Dal {formatInstant(r.startedAt)}
          {r.endedAt ? ` al ${formatInstant(r.endedAt)}` : ''} · aperto da {r.openedByName}
          {r.closedByName ? `, chiuso da ${r.closedByName}` : ''}
        </div>
      </td>
      <td>
        {r.entries.length === 0 ? (
          <span className="label">Nessun documento</span>
        ) : (
          <ul style={{ margin: 0, paddingLeft: 16 }}>
            {r.entries.map((e) => (
              <li key={e.id}>
                <span className="num">{e.signature}</span> {e.subject}
                <div className="label">
                  {formatInstant(e.registeredAt)} · {PROTOCOL_DIRECTION_LABELS[e.direction]} ·{' '}
                  {e.correspondent}
                  {e.carriedSignature ? ` · protocollo ${e.carriedSignature}` : ''}
                </div>
              </li>
            ))}
          </ul>
        )}
      </td>
    </tr>
  );
}

function EntryDialog({
  register,
  classes,
  onClose,
  onDone,
}: {
  register: EmergencyRegister;
  classes: TitolarioClass[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [dir, setDir] = useState<(typeof PROTOCOL_DIRECTIONS)[number]>('incoming');
  return (
    <Dialog title="Registra in emergenza" wide onClose={onClose}>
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
          let signature = '';
          const ok = await toast.run(async () => {
            const entry = await call(`/protocol/emergency-registers/${register.id}/entries`, {
              method: 'POST',
              schema: RegisteredEmergencyEntrySchema,
              body: {
                direction: dir,
                correspondent: String(f.get('correspondent')).trim(),
                subject: String(f.get('subject')).trim(),
                classId: String(f.get('classId')),
                registeredAt: instantOf(f, 'date', 'time'),
                ...(dir === 'incoming' ? { ...opt('senderReference'), ...opt('senderDate') } : {}),
                ...(document ? { documentSha256: await sha256Of(document) } : {}),
              },
            });
            signature = entry.signature;
          }, 'Documento registrato in emergenza');
          if (ok) {
            toast.ok(`Numero di emergenza ${signature}`);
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
          <DateField
            label="Data della registrazione"
            name="date"
            defaultValue={todayIso()}
            max={todayIso()}
            required
          />
          <TimeField label="Ora" name="time" defaultValue={nowClock()} required />
        </div>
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
          Documento (facoltativo: se ne registra l’impronta; il file si allega dopo la chiusura,
          alla registrazione del protocollo ordinario)
          <input type="file" name="file" />
        </label>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Registra e dai il numero di emergenza
        </button>
      </form>
    </Dialog>
  );
}
