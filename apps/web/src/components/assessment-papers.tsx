'use client';

import { DownloadSimpleIcon, EyeIcon, LockSimpleIcon, PaperclipIcon } from '@phosphor-icons/react';
import type { Assessment, Attachment } from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { fileOf, listAttachments, uploadAttachment } from '@/components/attachments';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, formatInstant, todayIso } from '@/lib/format';

/** What the composer gives: «Scarica» (.json), the print (PDF), «Scarica per Word» (.docx). */
const PAPER_FILES = '.json,.pdf,.docx,.odt,application/json,application/pdf';

/**
 * The paper of a planned test (PRV-1): the files of the composer attached by the teacher, one or
 * more (complete and simplified). Until the teacher shows it to the class only the teacher and
 * the presidenza see it; the API decides who may read and write, this only shows.
 */
export function AssessmentPapers({
  assessment,
  manage,
  onChanged,
}: {
  assessment: Assessment;
  /** The teacher of the test or the presidenza: attach, withdraw, show to the class. */
  manage: boolean;
  onChanged?: () => void;
}) {
  const { call, download } = useSession();
  const toast = useToast();
  const [withdrawing, setWithdrawing] = useState<Attachment | null>(null);
  const { data, error, reload } = useLoad(
    () => listAttachments(call, 'assessment', assessment.id),
    [call, assessment.id],
  );
  const files = (data ?? []).filter((f) => !f.cancellation);
  const released = assessment.papersReleasedAt !== null;
  const from = assessment.papersReleasableFrom;

  async function attach(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const file = fileOf(new FormData(form));
    if (!file) return;
    const ok = await toast.run(
      () => uploadAttachment(call, 'assessment', assessment.id, file),
      released ? 'File allegato: la classe lo vede già' : 'File allegato: lo vedi solo tu',
    );
    if (ok) {
      form.reset();
      void reload();
    }
  }

  async function release() {
    const ok = await toast.run(
      () => call(`/assessments/${assessment.id}/release-papers`, { method: 'POST', body: {} }),
      'La prova è visibile a studenti e famiglie della classe',
    );
    if (ok) onChanged?.();
  }

  return (
    <div className="form" style={{ marginTop: 8 }}>
      <p className="label" role="status">
        {released ? (
          <>
            <EyeIcon size={16} aria-hidden="true" /> Visibile alla classe dal{' '}
            {formatInstant(assessment.papersReleasedAt ?? '')}.
          </>
        ) : (
          <>
            <LockSimpleIcon size={16} aria-hidden="true" /> Riservata: la vedono solo il docente
            della verifica e la presidenza, mai studenti e famiglie prima della verifica.
          </>
        )}
      </p>
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : files.length === 0 ? (
        <p className="empty">
          {manage
            ? 'Nessun file. Allega la prova del compositore: il file di «Scarica», la stampa in PDF o il Word.'
            : 'Nessun file allegato.'}
        </p>
      ) : (
        <ul className="plain todo-list">
          {files.map((f) => (
            <li key={f.id} className="todo">
              <div className="what">
                {f.filename}
                <small>Allegato il {formatInstant(f.uploadedAt)}</small>
              </div>
              <button
                type="button"
                className="btn small line"
                onClick={() =>
                  void toast.run(
                    () => download(`/attachments/${f.id}/content`, f.filename),
                    'File scaricato',
                  )
                }
              >
                <DownloadSimpleIcon size={16} aria-hidden="true" /> Scarica
              </button>
              {manage ? (
                <button type="button" className="btn small ghost" onClick={() => setWithdrawing(f)}>
                  Ritira
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {manage && !assessment.cancellation ? (
        <>
          <form className="form" onSubmit={attach}>
            <label className="field">
              File della prova
              <input type="file" name="file" accept={PAPER_FILES} required />
            </label>
            <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
              <PaperclipIcon size={16} aria-hidden="true" /> Allega
            </button>
          </form>
          {released ? null : from === null ? (
            <p className="label">La scuola non mostra le prove alla classe.</p>
          ) : (
            <div>
              <button
                type="button"
                className="btn small accent"
                disabled={files.length === 0 || todayIso() < from}
                onClick={() => void release()}
              >
                <EyeIcon size={16} aria-hidden="true" /> Mostra alla classe
              </button>
              <p className="label">
                {todayIso() < from
                  ? `Si può mostrare alla classe dal ${formatDate(from)}.`
                  : 'Studenti e famiglie della classe potranno scaricarla.'}
              </p>
            </div>
          )}
        </>
      ) : null}
      {withdrawing ? (
        <CancelDialog
          title={`Ritira ${withdrawing.filename}`}
          hint="Il file resta nel registro come ritirato; nessuno lo scarica più."
          confirm="Ritira il file"
          onClose={() => setWithdrawing(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/attachments/${withdrawing.id}/withdraw`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'File ritirato',
              )
            ) {
              setWithdrawing(null);
              void reload();
            }
          }}
        />
      ) : null}
    </div>
  );
}
