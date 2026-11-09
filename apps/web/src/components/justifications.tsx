'use client';

import {
  BookOpenTextIcon,
  DownloadSimpleIcon,
  PaperclipIcon,
  PrinterIcon,
} from '@phosphor-icons/react';
import {
  type Attachment,
  type AttendanceEvent,
  RegisterSettingsSchema,
  StudentGuardiansSchema,
  StudentOverviewSchema,
} from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { formatDate, formatInstant, PAPER_JUSTIFICATION_LABELS, todayIso } from '@/lib/format';
import { fileOf, listAttachments, uploadAttachment } from './attachments';
import { describeEvent, REASONS } from './family';
import { DateField, SelectField } from './fields';
import { PrintPage, PrintSheet, printSheet } from './print-sheet';
import { CancelDialog } from './register/hours-table';
import { useSession } from './session';
import { useToast } from './toast';
import { Dialog, Empty, ErrorNote, Loading } from './ui';
import { useLoad } from './use-load';

/** The absences still to justify: not cancelled, not under a permission, not justified. */
export function toJustify(events: readonly AttendanceEvent[]): AttendanceEvent[] {
  return events.filter((a) => !a.cancellation && a.requiresJustification && !a.justified);
}

/** «Libretto, firmata da Mamma Verdi il 20/10/2026»: where a justification came from (HYB-4). */
export function justificationOrigin(
  a: AttendanceEvent,
  signerName?: (guardianshipId: string) => string | undefined,
): string | null {
  const j = a.justification;
  if (!j) return null;
  if (j.channel === 'register') return 'Nel registro';
  const paper = j.paperDocument ? PAPER_JUSTIFICATION_LABELS[j.paperDocument] : 'Su carta';
  const who =
    j.signedBy?.kind === 'student'
      ? 'dallo studente'
      : j.signedBy?.guardianshipId
        ? `da ${signerName?.(j.signedBy.guardianshipId) ?? 'un genitore'}`
        : null;
  return [paper, who ? `firmata ${who}` : null, j.signedOn ? `il ${formatDate(j.signedOn)}` : null]
    .filter(Boolean)
    .join(', ');
}

/**
 * The printable justification form (HYB-4) for who has no booklet: the student, the absences
 * still to justify already written, an empty line for the reason, the signature and the date.
 * Rendered as a direct child of the page; `printSheet()` prints it alone.
 */
export function JustificationFormSheet({
  school,
  student,
  className,
  events,
}: {
  school: string;
  student: string;
  className?: string | null;
  events: readonly AttendanceEvent[];
}) {
  return (
    <PrintSheet>
      <PrintPage
        school={school}
        title="Giustificazione delle assenze"
        subtitle={[student, className].filter(Boolean).join(' · ')}
        date={todayIso()}
        columns={['Assenza', 'Motivo']}
        rows={events.map((a) => ({ key: a.id, cells: [describeEvent(a), ''] }))}
        signatureLabel="Firma del genitore o dello studente maggiorenne"
        empty="Nessuna assenza da giustificare."
      >
        <p style={{ marginTop: '14pt' }}>
          Nome di chi firma: ______________________________ Data: ____________
        </p>
        <p>Da consegnare a scuola: il docente la registra e la segna «dal modulo».</p>
      </PrintPage>
    </PrintSheet>
  );
}

/** What a scan of the booklet page or the signed form may be. */
const SCAN_FILES = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';

/**
 * The scans attached to a paper justification (HYB-4), and the field to attach one: the booklet
 * page or the signed form. Without `onAttach` (a cancelled justification) only the list.
 */
export function JustificationScanFields({
  justificationId,
  files,
  onAttach,
  onDownload,
}: {
  justificationId: string;
  files: readonly Attachment[];
  onAttach?: (file: File) => Promise<boolean>;
  onDownload: (file: Attachment) => void;
}) {
  const live = files.filter((f) => !f.cancellation);
  return (
    <div style={{ marginTop: 6 }}>
      {live.length === 0 ? (
        <p className="label">Nessuna scansione allegata.</p>
      ) : (
        <ul className="plain">
          {live.map((f) => (
            <li key={f.id}>
              <button type="button" className="btn small line" onClick={() => onDownload(f)}>
                <DownloadSimpleIcon size={16} aria-hidden="true" />
                {f.filename}
              </button>{' '}
              <small>allegata il {formatInstant(f.uploadedAt)}</small>
            </li>
          ))}
        </ul>
      )}
      {onAttach ? (
        <form
          className="form-row"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const file = fileOf(new FormData(form));
            if (file && (await onAttach(file))) form.reset();
          }}
        >
          <label className="field">
            Scansione del libretto o del modulo
            <input
              type="file"
              name="file"
              accept={SCAN_FILES}
              required
              id={`scan-${justificationId}`}
            />
          </label>
          <button type="submit" className="btn small" style={{ alignSelf: 'end' }}>
            <PaperclipIcon size={16} aria-hidden="true" /> Allega
          </button>
        </form>
      ) : null}
    </div>
  );
}

/** The scans of one paper justification, loaded from the API (attachment kind `justification`). */
function JustificationScan({
  justificationId,
  cancelled,
}: {
  justificationId: string;
  cancelled: boolean;
}) {
  const { call, download } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => listAttachments(call, 'justification', justificationId),
    [call, justificationId],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading rows={1} />;
  return (
    <JustificationScanFields
      justificationId={justificationId}
      files={data}
      onDownload={(f) =>
        void toast.run(() => download(`/attachments/${f.id}/content`, f.filename), 'File scaricato')
      }
      onAttach={
        cancelled
          ? undefined
          : async (file) => {
              const ok = await toast.run(
                () => uploadAttachment(call, 'justification', justificationId, file),
                'Scansione allegata',
              );
              if (ok) void reload();
              return Boolean(ok);
            }
      }
    />
  );
}

/**
 * The booklet of one student (HYB-4), for a teacher of the class or the office: the absences to
 * justify, each recorded from the booklet or the form with who signed and the date written on
 * it; the paper ones cancelled with a reason; the form to print with the absences already written.
 */
export function PaperJustificationsDialog({
  studentId,
  studentName,
  onClose,
  onPrint,
}: {
  studentId: string;
  studentName: string;
  onClose: () => void;
  /** The parent renders the printable form outside the dialog, then prints it. */
  onPrint: (events: AttendanceEvent[]) => void;
}) {
  const { call, personName } = useSession();
  const toast = useToast();
  const [recording, setRecording] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<AttendanceEvent | null>(null);
  const { data, error, reload } = useLoad(async () => {
    const [overview, guardians, settings] = await Promise.all([
      call(`/students/${studentId}/overview`, { schema: StudentOverviewSchema }),
      call(`/students/${studentId}/guardians`, { schema: StudentGuardiansSchema }).catch(
        () => null,
      ),
      call('/school/register-settings', { schema: RegisterSettingsSchema }).catch(() => null),
    ]);
    return { overview, guardians, channel: settings?.justificationChannel ?? 'both' };
  }, [call, studentId]);

  if (cancelling?.justification)
    return (
      <CancelDialog
        title="Annulla la giustificazione"
        hint={`${describeEvent(cancelling)}. L’assenza torna da giustificare; l’annullamento resta nel registro.`}
        confirm="Annulla la giustificazione"
        onClose={() => setCancelling(null)}
        onConfirm={async (reason) => {
          const id = cancelling.justification?.id;
          const ok = await toast.run(
            () => call(`/justifications/${id}/cancel`, { method: 'POST', body: { reason } }),
            'Giustificazione annullata',
          );
          if (ok) {
            setCancelling(null);
            void reload();
          }
        }}
      />
    );

  const signers = [
    ...(data?.guardians?.guardians ?? [])
      .filter((g) => g.canJustify && !g.accessDenied)
      .map((g) => ({ value: `guardian:${g.guardianshipId}`, label: g.displayName })),
    ...(data?.guardians?.isAdult
      ? [{ value: 'student', label: `${studentName} (maggiorenne)` }]
      : []),
  ];
  const signerName = (id: string) =>
    data?.guardians?.guardians.find((g) => g.guardianshipId === id)?.displayName;
  const live = (data?.overview.attendance ?? []).filter((a) => !a.cancellation);
  const pending = toJustify(live);
  const onPaper = live.filter((a) => a.justification?.channel === 'paper').reverse();

  async function record(event: AttendanceEvent, e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const signer = String(form.get('signer') ?? '');
    const note = String(form.get('note') ?? '').trim();
    const reason = String(form.get('reason') ?? REASONS[0]);
    const body = {
      attendanceEventId: event.id,
      reason: note ? `${reason}: ${note}` : reason,
      paper: {
        document: String(form.get('document') ?? 'booklet'),
        signedBy: signer.startsWith('guardian:')
          ? { kind: 'guardian', guardianshipId: signer.slice('guardian:'.length) }
          : { kind: 'student' },
        signedOn: String(form.get('signedOn') ?? todayIso()),
      },
    };
    const ok = await toast.run(
      () => call('/justifications', { method: 'POST', body }),
      'Giustificazione dal libretto registrata',
    );
    if (ok) {
      setRecording(null);
      void reload();
    }
  }

  return (
    <Dialog title={`Libretto di ${studentName}`} onClose={onClose} wide>
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={3} />
      ) : (
        <>
          {data.channel === 'register' ? null : (
            <div className="actions" style={{ marginBottom: 8 }}>
              <button type="button" className="btn small line" onClick={() => onPrint(pending)}>
                <PrinterIcon size={16} weight="bold" aria-hidden="true" />
                Stampa il modulo di giustificazione
              </button>
            </div>
          )}
          <h3>Da giustificare</h3>
          {data.channel === 'register' && pending.length > 0 ? (
            <p className="callout">
              La scuola raccoglie le giustificazioni solo nel registro: le scrive la famiglia dal
              suo accesso, il libretto non vale.
            </p>
          ) : null}
          {pending.length === 0 ? (
            <Empty title="Niente da giustificare.">
              Le assenze giustificate dalla famiglia nel registro compaiono già come giustificate.
            </Empty>
          ) : (
            <ul className="plain todo-list">
              {pending.map((a) => (
                <li key={a.id} className="todo" style={{ display: 'block' }}>
                  <div className="what">{describeEvent(a)}</div>
                  {data.channel === 'register' ? null : recording === a.id ? (
                    <form className="form" onSubmit={(e) => void record(a, e)}>
                      <div className="form-row">
                        <SelectField
                          label="Scritta su"
                          name="document"
                          defaultValue="booklet"
                          options={Object.entries(PAPER_JUSTIFICATION_LABELS).map(
                            ([value, label]) => ({ value, label }),
                          )}
                        />
                        <SelectField
                          label="Firmata da"
                          name="signer"
                          required
                          options={signers}
                          placeholder={
                            signers.length
                              ? 'Scegli chi ha firmato'
                              : 'Nessun genitore che giustifica'
                          }
                        />
                        <DateField
                          label="Data scritta"
                          name="signedOn"
                          required
                          defaultValue={todayIso()}
                          max={todayIso()}
                        />
                      </div>
                      <div className="form-row">
                        <SelectField
                          label="Motivo"
                          name="reason"
                          defaultValue={REASONS[0]}
                          options={REASONS.map((r) => ({ value: r, label: r }))}
                        />
                        <label className="field">
                          Dettagli (facoltativi)
                          <input name="note" maxLength={900} />
                        </label>
                      </div>
                      <div className="actions">
                        <button
                          type="submit"
                          className="btn small accent"
                          disabled={signers.length === 0}
                        >
                          Registra
                        </button>
                        <button
                          type="button"
                          className="btn small ghost"
                          onClick={() => setRecording(null)}
                        >
                          Lascia
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      className="btn small"
                      style={{ marginTop: 6 }}
                      onClick={() => setRecording(a.id)}
                    >
                      <BookOpenTextIcon size={16} weight="bold" aria-hidden="true" />
                      Dal libretto o dal modulo
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <h3 style={{ marginTop: 16 }}>Giustificate su carta</h3>
          {onPaper.length === 0 ? (
            <p className="empty">Nessuna giustificazione su carta.</p>
          ) : (
            <ul className="plain todo-list">
              {onPaper.map((a) => (
                <li key={a.id} className="todo">
                  <div className="what">
                    {describeEvent(a)}
                    <span className="label" style={{ display: 'block' }}>
                      {justificationOrigin(a, signerName)}
                      {a.justification
                        ? `; registrata da ${personName(a.justification.justifiedBy)}`
                        : ''}
                    </span>
                    {a.justification ? (
                      <JustificationScan
                        justificationId={a.justification.id}
                        cancelled={Boolean(a.cancellation)}
                      />
                    ) : null}
                  </div>
                  <span className={`tag ${a.justification?.accepted ? 'green' : 'amber'}`}>
                    {a.justification?.accepted ? 'Accettata' : 'Da accettare'}
                  </span>
                  <button
                    type="button"
                    className="btn small ghost"
                    onClick={() => setCancelling(a)}
                  >
                    Annulla
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Dialog>
  );
}
