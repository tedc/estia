'use client';

import { HandWavingIcon, PrinterIcon } from '@phosphor-icons/react';
import type { AttendanceSheet } from '@registro/contracts';
import { listAttachments, uploadAttachment } from '@/components/attachments';
import { PrintPortal, ScanUpload, usePrintOnly } from '@/components/collegial-signatures';
import { PrintPage } from '@/components/print-sheet';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { useLoad } from '@/components/use-load';
import { BODY_ROLE_LABELS, clockOf } from '@/lib/format';

const SOURCE_LABELS: Record<string, string> = {
  self: 'segnato da sé',
  sheet: 'dal foglio firmato',
  register: 'dal segretario',
};

/** How an attendance was taken, in words: «presente, segnato da sé alle 15:02». */
export function attendanceSourceText(row: AttendanceSheet['rows'][number]): string | null {
  if (row.present === null || !row.source) return null;
  const how = SOURCE_LABELS[row.source] ?? 'nel registro';
  return row.recordedAt ? `${how} alle ${clockOf(row.recordedAt)}` : how;
}

/**
 * The attendance of a meeting between paper and register (HYB-7): who is convened marks
 * «presente» with a tap on the day; the sheet to sign on entering and leaving is printed from
 * the convocation, and its scan is attached once signed. The secretary records it in the
 * register from the form of the page.
 */
export function AttendanceSheetActions({
  meetingId,
  sheet,
  title,
  date,
  onChanged,
}: {
  meetingId: string;
  sheet: AttendanceSheet;
  title: string;
  date: string;
  onChanged: () => void;
}) {
  const { call, school } = useSession();
  const toast = useToast();
  const onPaper = sheet.channel !== 'register';
  const scans = useLoad(
    () =>
      onPaper
        ? listAttachments(call, 'meeting_attendance_sheet', meetingId).catch(() => [])
        : Promise.resolve([]),
    [call, meetingId, onPaper],
  );
  const [printing, print] = usePrintOnly();
  const mine = sheet.rows.find((r) => r.attendanceId === sheet.mine) ?? null;

  return (
    <div className="stack" style={{ marginTop: 10 }}>
      {mine ? (
        <p className="no-print">
          {mine.present ? (
            <span className="tag green">
              Sei presente{attendanceSourceText(mine) ? `, ${attendanceSourceText(mine)}` : ''}
            </span>
          ) : sheet.selfMark.ok ? (
            <button
              type="button"
              className="btn accent"
              onClick={async () => {
                if (
                  await toast.run(
                    () =>
                      call(`/body-meetings/${meetingId}/attendance/self`, {
                        method: 'POST',
                        body: {},
                      }),
                    'Presenza registrata',
                  )
                )
                  onChanged();
              }}
            >
              <HandWavingIcon size={16} aria-hidden="true" /> Sono presente
            </button>
          ) : sheet.selfMark.reason === 'not_meeting_day' ? (
            <span className="label">Ti segni presente il giorno della riunione.</span>
          ) : null}
        </p>
      ) : null}
      {onPaper ? (
        <div className="actions no-print">
          <button type="button" className="btn small line" onClick={print}>
            <PrinterIcon size={14} aria-hidden="true" /> Stampa il foglio presenze
          </button>
          <ScanUpload
            label="Allega il foglio firmato"
            onFile={async (file) => {
              if (
                await toast.run(
                  () => uploadAttachment(call, 'meeting_attendance_sheet', meetingId, file),
                  'Foglio presenze allegato',
                )
              )
                void scans.reload();
            }}
          />
          {scans.data?.filter((f) => !f.cancellation).length ? (
            <span className="label">
              Allegati:{' '}
              {scans.data
                .filter((f) => !f.cancellation)
                .map((f) => f.filename)
                .join(', ')}
            </span>
          ) : null}
        </div>
      ) : null}
      {onPaper && printing ? (
        <PrintPortal>
          <PrintPage
            school={school.schoolName}
            title={`Foglio presenze: ${title}`}
            date={date}
            columns={['Componente', 'Ruolo', 'Firma ingresso']}
            signatureLabel="Firma uscita"
            rows={sheet.rows.map((r) => ({
              key: r.attendanceId,
              cells: [
                r.displayName,
                BODY_ROLE_LABELS[r.role],
                r.present && r.source !== 'sheet'
                  ? `presente nel registro${r.recordedAt ? ` alle ${clockOf(r.recordedAt)}` : ''}`
                  : '',
              ],
            }))}
            empty="Nessun convocato."
          >
            <p style={{ marginTop: 18 }}>Il segretario ________________________________</p>
          </PrintPage>
        </PrintPortal>
      ) : null}
    </div>
  );
}
