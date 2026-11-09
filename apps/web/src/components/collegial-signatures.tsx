'use client';

import { CheckCircleIcon, NotePencilIcon, PrinterIcon, SignatureIcon } from '@phosphor-icons/react';
import {
  type Attachment,
  type CollegialSignatures,
  CollegialSignaturesSchema,
  CreatedResponseSchema,
} from '@registro/contracts';
import { type ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatDate, formatInstant, todayIso } from '@/lib/format';
import { fileOf, listAttachments, uploadAttachment } from './attachments';
import { DateField } from './fields';
import { PrintSheet, printedText, printSheet, signedInRegisterText } from './print-sheet';
import { CancelDialog } from './register/hours-table';
import { useSession } from './session';
import { useToast } from './toast';
import { Block, Dialog, ErrorNote, Loading, Scroll } from './ui';
import { useLoad } from './use-load';

const ROLE_LABELS: Record<string, string> = {
  chair: 'Presidente',
  secretary: 'Segretario',
  teacher: 'Docente',
};
const SIGN_AS: Record<string, string> = {
  chair: 'Firma come presidente',
  secretary: 'Firma come segretario',
  teacher: 'Firma',
};

type PaperKind = Extract<
  Attachment['ownerKind'],
  'meeting_minutes_paper' | 'scrutiny_minutes_paper' | 'scrutiny_board_paper'
>;

/**
 * A page with more than one printable sheet renders each only while it is printed, so
 * `printSheet()` prints just that one: `start()` renders it, prints, then takes it away.
 */
export function usePrintOnly(): [boolean, () => void] {
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!active) return;
    const done = () => setActive(false);
    window.addEventListener('afterprint', done, { once: true });
    printSheet();
    return () => window.removeEventListener('afterprint', done);
  }, [active]);
  return [active, () => setActive(true)];
}

/**
 * A sheet printed from inside a block: the print rules show only the `.print-sheet` children of
 * `.main`, so the sheet is rendered there.
 */
export function PrintPortal({ children }: { children: ReactNode }) {
  const main = typeof document === 'undefined' ? null : document.getElementById('contenuto');
  return main ? createPortal(<PrintSheet>{children}</PrintSheet>, main) : null;
}

/** What the printed act shows above the signatures (the minutes); absent: no printed sheet. */
export interface PrintedAct {
  school: string;
  title: string;
  subtitle?: string;
  body: string;
}

/**
 * The signatures of a collegial act (HYB-7): the minutes of a meeting or of a scrutinio, the
 * tabellone. Each signature it wants, given in the register (with the date) or still to give;
 * with paper in the school's choice, «firmato su carta» recorded with the date of the sheet,
 * cancelled with a reason, with the scanned sheet attached. The API decides who may sign: the
 * buttons are offered to whoever has not signed yet. `path` is the act's path in the API
 * (`/body-meetings/…/minutes/2`, `/scrutinies/…/board`).
 */
export function CollegialSignaturesPanel({
  path,
  paperKind,
  title,
  printed,
  onChanged,
}: {
  path: string;
  paperKind: PaperKind;
  title: string;
  printed?: PrintedAct;
  onChanged?: () => void;
}) {
  const { call, me } = useSession();
  const toast = useToast();
  const [recording, setRecording] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [printing, print] = usePrintOnly();
  const { data, error, reload } = useLoad(async () => {
    const view = await call(`${path}/signatures`, { schema: CollegialSignaturesSchema });
    const scans = view.paper ? await listAttachments(call, paperKind, view.paper.id) : [];
    return { view, scans };
  }, [call, path, paperKind]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading rows={3} />;
  const { view, scans } = data;
  const inRegister = view.channel !== 'paper';
  const onPaper = view.channel !== 'register';
  const mine = view.slots.some((s) => s.signature?.userId === me.user.id);
  const done = () => {
    void reload();
    onChanged?.();
  };

  async function sign(role: string) {
    if (
      await toast.run(
        () => call(`${path}/signatures`, { method: 'POST', body: { role } }),
        'Firma registrata',
      )
    )
      done();
  }

  return (
    <Block
      title={title}
      hint={signaturesStatusText(view)}
      action={
        <div className="actions no-print">
          {printed ? (
            <button type="button" className="btn small line" onClick={print}>
              <PrinterIcon size={14} aria-hidden="true" /> Stampa con le firme
            </button>
          ) : null}
          {onPaper && !view.paper ? (
            <button type="button" className="btn small line" onClick={() => setRecording(true)}>
              <NotePencilIcon size={14} aria-hidden="true" /> Firmato su carta
            </button>
          ) : null}
        </div>
      }
    >
      <p style={{ marginTop: 8 }}>
        {view.progress.where ? (
          <span className="tag green">
            <CheckCircleIcon size={14} weight="fill" aria-hidden="true" />{' '}
            {view.progress.where === 'paper' ? 'Firmato su carta' : 'Firmato nel registro'}
          </span>
        ) : (
          <span className="tag amber">
            Da firmare: {view.progress.signed} firme su {view.progress.of} nel registro
          </span>
        )}
      </p>
      <Scroll>
        <table className="table">
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              <th scope="col">Ruolo</th>
              <th scope="col">Nome</th>
              <th scope="col" className="signature">
                Firma
              </th>
            </tr>
          </thead>
          <tbody>
            {view.slots.map((slot, i) => (
              <tr key={`${slot.role}-${slot.userId ?? i}`}>
                <th scope="row">{ROLE_LABELS[slot.role] ?? slot.role}</th>
                <td>{slot.signature?.displayName ?? slot.displayName ?? '–'}</td>
                <td className="signature">
                  {slot.signature ? (
                    signedInRegisterText(slot.signature.signedAt)
                  ) : inRegister &&
                    !mine &&
                    (slot.role !== 'teacher' || slot.userId === me.user.id) ? (
                    <button
                      type="button"
                      className="btn small accent no-print"
                      onClick={() => void sign(slot.role)}
                    >
                      <SignatureIcon size={14} aria-hidden="true" /> {SIGN_AS[slot.role] ?? 'Firma'}
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Scroll>
      {view.paper ? (
        <div className="note" style={{ marginTop: 12 }}>
          <p>
            Firmato su carta il {formatDate(view.paper.signedOn)}, registrato il{' '}
            {formatInstant(view.paper.recordedAt)}.
          </p>
          {scans.length ? (
            <ul className="plain">
              {scans
                .filter((f) => !f.cancellation)
                .map((f) => (
                  <li key={f.id}>{f.filename}</li>
                ))}
            </ul>
          ) : null}
          <div className="actions no-print" style={{ marginTop: 8 }}>
            <ScanUpload
              onFile={async (file) => {
                if (!view.paper) return;
                const paper = view.paper;
                if (
                  await toast.run(
                    () => uploadAttachment(call, paperKind, paper.id, file),
                    'Scansione allegata',
                  )
                )
                  void reload();
              }}
            />
            <button type="button" className="btn small ghost" onClick={() => setCancelling(true)}>
              Annulla la firma su carta
            </button>
          </div>
        </div>
      ) : null}
      {!inRegister ? (
        <p className="label" style={{ marginTop: 8 }}>
          La scuola firma questo atto solo su carta: si stampa, si firma, la segreteria lo registra.
        </p>
      ) : null}
      {printed && printing ? <PrintedSheet act={printed} view={view} /> : null}
      {recording ? (
        <PaperDialog
          title={`${title}: firmato su carta`}
          onClose={() => setRecording(false)}
          onConfirm={async (signedOn, file) => {
            const ok = await toast.run(async () => {
              const created = await call(`${path}/paper-signature`, {
                method: 'POST',
                body: { signedOn },
                schema: CreatedResponseSchema,
              });
              if (file) await uploadAttachment(call, paperKind, created.id, file);
            }, 'Firma su carta registrata');
            if (ok) {
              setRecording(false);
              done();
            }
          }}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title="Annulla la firma su carta"
          hint="La registrazione resta nello storico con il motivo; l’atto firmato resta chiuso."
          confirm="Annulla la firma su carta"
          onClose={() => setCancelling(false)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () => call(`${path}/paper-signature/cancel`, { method: 'POST', body: { reason } }),
              'Firma su carta annullata',
            );
            if (ok) {
              setCancelling(false);
              done();
            }
          }}
        />
      ) : null}
    </Block>
  );
}

/** The state of the signatures in words, for the hint of the block. */
export function signaturesStatusText(view: CollegialSignatures): string {
  if (view.progress.where === 'register' && view.progress.at)
    return `Firmato nel registro il ${formatInstant(view.progress.at)}`;
  if (view.progress.where === 'paper' && view.paper)
    return `Firmato su carta il ${formatDate(view.paper.signedOn)}`;
  if (view.channel === 'paper') return 'Da stampare e firmare su carta';
  if (view.channel === 'register') return 'Da firmare nel registro';
  return 'Da firmare nel registro o su carta';
}

/** The act printed with its signatures: already given ones say so, the others have the box. */
function PrintedSheet({ act, view }: { act: PrintedAct; view: CollegialSignatures }) {
  const printedAt = new Date().toISOString();
  return (
    <PrintPortal>
      <section className="print-page">
        <header className="print-head">
          <p className="print-school">{act.school}</p>
          <h2>{act.title}</h2>
          {act.subtitle ? <p className="print-sub">{act.subtitle}</p> : null}
        </header>
        <div className="doc" style={{ whiteSpace: 'pre-wrap' }}>
          {act.body}
        </div>
        <table className="table" style={{ marginTop: 16 }}>
          <thead>
            <tr>
              <th scope="col">Ruolo</th>
              <th scope="col">Nome</th>
              <th scope="col">Firma</th>
            </tr>
          </thead>
          <tbody>
            {view.slots.map((slot, i) => (
              <tr key={`${slot.role}-${slot.userId ?? i}`}>
                <td>{ROLE_LABELS[slot.role] ?? slot.role}</td>
                <td>{slot.signature?.displayName ?? slot.displayName ?? ''}</td>
                <td className="signature">
                  {slot.signature ? signedInRegisterText(slot.signature.signedAt) : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <footer className="print-foot">{printedText(printedAt)}</footer>
      </section>
    </PrintPortal>
  );
}

/** A file field that uploads the scanned sheet as soon as it is chosen. */
export function ScanUpload({
  label = 'Allega la scansione',
  onFile,
}: {
  label?: string;
  onFile: (file: File) => Promise<void>;
}) {
  return (
    <label className="btn small line" style={{ cursor: 'pointer' }}>
      {label}
      <input
        type="file"
        className="sr-only"
        accept="application/pdf,image/*"
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) await onFile(file);
        }}
      />
    </label>
  );
}

function PaperDialog({
  title,
  onClose,
  onConfirm,
}: {
  title: string;
  onClose: () => void;
  onConfirm: (signedOn: string, file: File | null) => Promise<void>;
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void onConfirm(String(f.get('signedOn') || todayIso()), fileOf(f));
        }}
      >
        <DateField
          label="Data scritta sul foglio firmato"
          name="signedOn"
          defaultValue={todayIso()}
          required
        />
        <label className="field">
          Scansione del foglio firmato (facoltativa, PDF o immagine)
          <input type="file" name="file" accept="application/pdf,image/*" />
        </label>
        <p className="label">
          Si registra chi lo segna e quando. Se è sbagliata, si annulla con il motivo.
        </p>
        <div className="actions">
          <button type="submit" className="btn accent">
            Registra la firma su carta
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Lascia stare
          </button>
        </div>
      </form>
    </Dialog>
  );
}
