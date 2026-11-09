'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import {
  CreatedResponseSchema,
  type ReportCardReceiptRow,
  ReportCardReceiptsSchema,
  StudentGuardiansSchema,
} from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { fileOf, uploadAttachment } from '@/components/attachments';
import { DateField, SelectField } from '@/components/fields';
import { PrintPage, PrintSheet, printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { dateOfInstant, formatDate, formatInstant, todayIso } from '@/lib/format';

/** Where one pagella was received, in words: in the register, on paper, or not yet. */
export function receiptText(row: ReportCardReceiptRow): string | null {
  if (row.progress.where === 'register' && row.acknowledgement)
    return `vista nel registro da ${row.acknowledgement.byName} il ${formatDate(dateOfInstant(row.acknowledgement.at))}`;
  if (row.progress.where === 'paper' && row.paper)
    return `consegnata e firmata da ${row.paper.guardianName} il ${formatDate(row.paper.signedOn)}`;
  return null;
}

/**
 * Who has seen the pagella of the class (HYB-10): in the register (the family confirmed) or on
 * paper (the office recorded it handed over and signed, the scan attached if wanted), and who is
 * missing. The office records and cancels with a reason; the sheet prints for the delivery day.
 */
export function ReportCardReceiptsBlock({
  scrutinyId,
  title,
}: {
  scrutinyId: string;
  title: string;
}) {
  const { call, can, school } = useSession();
  const toast = useToast();
  const [recording, setRecording] = useState<ReportCardReceiptRow | null>(null);
  const [cancelling, setCancelling] = useState<ReportCardReceiptRow | null>(null);
  const { data, error, reload } = useLoad(
    () =>
      call(`/scrutinies/${scrutinyId}/report-card-receipts`, { schema: ReportCardReceiptsSchema }),
    [call, scrutinyId],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading rows={3} />;
  if (!data.closedAt) return null;
  const office = can.office;

  return (
    <Block
      title="Consegna delle pagelle"
      hint={
        data.channel === 'both'
          ? 'Vale la presa visione nel registro o la consegna firmata in segreteria'
          : data.channel === 'register'
            ? 'La scuola raccoglie la presa visione solo nel registro'
            : 'La scuola raccoglie la firma solo su carta'
      }
      action={
        <button type="button" className="btn small line" onClick={() => printSheet()}>
          <PrinterIcon size={16} aria-hidden="true" /> Stampa il foglio
        </button>
      }
    >
      <div className="stats" style={{ marginTop: 12 }}>
        <Stat label="Nel registro" value={data.summary.inRegister} of={data.summary.total} />
        <Stat label="Su carta" value={data.summary.onPaper} of={data.summary.total} />
        <Stat
          label="Mancano"
          value={data.summary.missing}
          tone={data.summary.missing ? 'amber' : 'green'}
        />
      </div>
      {data.students.length === 0 ? (
        <Empty title="Nessuno studente nello scrutinio." />
      ) : (
        <table className="table" style={{ marginTop: 12 }}>
          <caption className="label">Presa visione della pagella, studente per studente</caption>
          <thead>
            <tr>
              <th scope="col">Studente</th>
              <th scope="col">Stato</th>
              {office ? <th scope="col">Azioni</th> : null}
            </tr>
          </thead>
          <tbody>
            {data.students.map((s) => {
              const text = receiptText(s);
              return (
                <tr key={s.studentId}>
                  <th scope="row">
                    {s.familyName} {s.givenName}
                  </th>
                  <td>
                    {text ? (
                      <span className="tag green">{text}</span>
                    ) : (
                      <span className="tag amber">manca</span>
                    )}
                    {s.paper && s.progress.where === 'register' ? (
                      <small className="muted">
                        {' '}
                        (anche su carta il {formatDate(s.paper.signedOn)})
                      </small>
                    ) : null}
                  </td>
                  {office ? (
                    <td>
                      {s.paper ? (
                        <button
                          type="button"
                          className="btn small ghost"
                          onClick={() => setCancelling(s)}
                        >
                          Annulla la consegna
                        </button>
                      ) : data.signatureColumn ? (
                        <button
                          type="button"
                          className="btn small line"
                          onClick={() => setRecording(s)}
                        >
                          Consegnata e firmata
                        </button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <PrintSheet>
        <PrintPage
          school={school.schoolName}
          title={`Consegna della ${title.toLowerCase()}`}
          date={todayIso()}
          columns={['Studente', 'Genitore o tutore']}
          signature={data.signatureColumn}
          signatureLabel="Firma per ricevuta"
          rows={data.students.map((s) => ({
            key: s.studentId,
            cells: [`${s.familyName} ${s.givenName}`, ''],
            signed: receiptText(s),
          }))}
        />
      </PrintSheet>
      {recording ? (
        <RecordPaperDialog
          scrutinyId={scrutinyId}
          row={recording}
          onClose={() => setRecording(null)}
          onDone={() => void reload()}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={`Annulla la consegna della pagella di ${cancelling.givenName} ${cancelling.familyName}`}
          hint="La consegna resta nello storico con il motivo; poi si può registrare di nuovo."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(
                    `/scrutinies/${scrutinyId}/report-cards/${cancelling.studentId}/paper-receipt/cancel`,
                    { method: 'POST', body: { reason } },
                  ),
                'Consegna annullata',
              )
            ) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </Block>
  );
}

/** The office records a pagella handed over and signed: the guardian, the date, the scan. */
function RecordPaperDialog({
  scrutinyId,
  row,
  onClose,
  onDone,
}: {
  scrutinyId: string;
  row: ReportCardReceiptRow;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const guardians = useLoad(
    () => call(`/students/${row.studentId}/guardians`, { schema: StudentGuardiansSchema }),
    [call, row.studentId],
  );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const file = fileOf(f);
    const ok = await toast.run(async () => {
      const { id } = await call(
        `/scrutinies/${scrutinyId}/report-cards/${row.studentId}/paper-receipt`,
        {
          method: 'POST',
          body: { guardianId: String(f.get('guardianId')), signedOn: String(f.get('signedOn')) },
          schema: CreatedResponseSchema,
        },
      );
      if (file) await uploadAttachment(call, 'report_card_receipt', id, file);
    }, 'Consegna registrata');
    if (ok) {
      onDone();
      onClose();
    }
  }

  const people = guardians.data
    ? guardians.data.guardians
        .filter((g) => !g.accessDenied)
        .map((g) => ({ value: g.userId, label: g.displayName }))
    : [];
  // A student of age with an account may sign the delivery sheet themselves.
  const studentUserId = guardians.data?.isAdult ? guardians.data.studentUserId : null;
  if (studentUserId)
    people.push({
      value: studentUserId,
      label: `${row.givenName} ${row.familyName} (lo studente maggiorenne)`,
    });

  return (
    <Dialog
      title={`Pagella di ${row.givenName} ${row.familyName}: consegnata e firmata`}
      onClose={onClose}
    >
      {guardians.error ? <ErrorNote error={guardians.error} retry={guardians.reload} /> : null}
      {!guardians.data ? (
        <Loading rows={2} />
      ) : people.length === 0 ? (
        <Empty title="Nessuno può firmare: lo studente non ha genitori o tutori registrati.">
          Aggiungili nella scheda dello studente (o, se è maggiorenne, il suo accesso al registro),
          poi registra la consegna.
        </Empty>
      ) : (
        <form className="form" onSubmit={submit}>
          <SelectField label="Ha firmato" name="guardianId" required options={people} />
          <DateField
            label="Data della firma"
            name="signedOn"
            required
            max={todayIso()}
            defaultValue={todayIso()}
          />
          <label className="field">
            Scansione del foglio firmato (facoltativa, PDF o immagine)
            <input type="file" name="file" />
          </label>
          <p className="label">
            Resta scritto chi registra e quando ({formatInstant(new Date().toISOString())}); se è
            sbagliata, si annulla con il motivo.
          </p>
          <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
            Registra la consegna
          </button>
        </form>
      )}
    </Dialog>
  );
}
