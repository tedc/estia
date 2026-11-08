'use client';

import { CreatedResponseSchema, SubstitutionSheetSchema } from '@registro/contracts';
import { fileOf, listAttachments, uploadAttachment } from '@/components/attachments';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatInstant } from '@/lib/format';

/**
 * The signed paper of the day's sheet, scanned (SUB-7), optional: attached to the day, for the
 * office and the presidenza. The marks «firmato sul foglio» stay one by one on the substitutions.
 */
export function SheetScanBlock({ date }: { date: string }) {
  const { call, download } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(async () => {
    const sheet = await call(`/substitution-sheets?date=${date}`, {
      schema: SubstitutionSheetSchema,
    });
    const files = sheet.id ? await listAttachments(call, 'substitution_sheet', sheet.id) : [];
    return { sheet, files: files.filter((f) => !f.cancellation) };
  }, [call, date]);

  return (
    <Block title="Foglio firmato" hint="Facoltativo: la scansione del foglio della giornata">
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={1} />
      ) : (
        <>
          {data.files.length === 0 ? (
            <p className="empty">Nessuna scansione per questo giorno.</p>
          ) : (
            <ul className="plain todo-list">
              {data.files.map((f) => (
                <li key={f.id} className="todo">
                  <div className="what">
                    {f.filename}
                    <small>{formatInstant(f.uploadedAt)}</small>
                  </div>
                  <button
                    type="button"
                    className="btn small line"
                    aria-label={`Scarica ${f.filename}`}
                    onClick={() =>
                      void toast.run(
                        () => download(`/attachments/${f.id}/content`, f.filename),
                        'File scaricato',
                      )
                    }
                  >
                    Scarica
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const file = fileOf(new FormData(form));
              if (!file) return;
              const ok = await toast.run(async () => {
                const sheet =
                  data.sheet.id ??
                  (
                    await call('/substitution-sheets', {
                      method: 'POST',
                      body: { date },
                      schema: CreatedResponseSchema,
                    })
                  ).id;
                await uploadAttachment(call, 'substitution_sheet', sheet, file);
              }, 'Foglio allegato');
              if (ok) {
                form.reset();
                void reload();
              }
            }}
          >
            <label className="field">
              Scansione del foglio firmato (PDF o immagine)
              <input type="file" name="file" required />
            </label>
            <button type="submit" className="btn line" style={{ width: 'fit-content' }}>
              Allega
            </button>
          </form>
        </>
      )}
    </Block>
  );
}
