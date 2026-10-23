'use client';

import {
  CreatedResponseSchema,
  type TransparencyItem,
  TransparencyItemSchema,
  TransparencySectionSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { fileOf, listAttachments, uploadAttachment } from '@/components/attachments';
import { PublicLink } from '@/components/public-link';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, formatInstant } from '@/lib/format';

type Section = z.infer<typeof TransparencySectionSchema>;

/**
 * Amministrazione trasparente (D.Lgs. 33/2013): sections, each with its contents and the date of
 * the last update; a content is replaced by a newer one or withdrawn, never edited.
 */
export default function TransparencyPage() {
  const { call, can, download } = useSession();
  const toast = useToast();
  const [selected, setSelected] = useState<string | null>(null);
  const [writing, setWriting] = useState<{ replaces?: TransparencyItem } | null>(null);
  const [withdrawing, setWithdrawing] = useState<TransparencyItem | null>(null);
  const [addingSection, setAddingSection] = useState(false);
  const mayPublish = can.has('albo.publish');
  const mayKeep = can.has('albo.cancel');
  const { data, error, reload } = useLoad(async () => {
    const [sections, items] = await Promise.all([
      call('/transparency/sections', { schema: z.array(TransparencySectionSchema) }),
      call('/transparency/items', { schema: z.array(TransparencyItemSchema) }),
    ]);
    return { sections, items };
  }, [call]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const sections = data.sections
    .filter((s) => !s.cancellation)
    .sort((a, b) => a.slug.localeCompare(b.slug, 'it') || a.position - b.position);
  const live = (sectionId: string) =>
    data.items.filter((i) => i.sectionId === sectionId && !i.cancellation && !i.replacedById);
  const lastUpdate = (sectionId: string) =>
    live(sectionId)
      .map((i) => i.publishedAt)
      .sort()
      .at(-1) ?? null;
  const current = sections.find((s) => s.id === selected) ?? sections[0] ?? null;
  const depth = (s: Section) => s.slug.split('/').length - 1;
  const empty = sections.filter((s) => live(s.id).length === 0).length;

  return (
    <>
      <PageHead
        title="Amministrazione trasparente"
        subtitle="Le sezioni del D.Lgs. 33/2013 con la data dell’ultimo aggiornamento, come le legge il pubblico"
        aside={
          <div className="stats">
            <Stat label="Sezioni" value={sections.length} />
            <Stat label="Senza contenuti" value={empty} tone={empty ? 'amber' : undefined} />
          </div>
        }
      />
      <PublicLink page="trasparenza" />
      {sections.length === 0 ? (
        <div className="callout" style={{ marginTop: 20 }}>
          <div style={{ flex: 1 }}>
            Nessuna sezione.{' '}
            {mayKeep
              ? 'Carica le sezioni previste dalla legge, poi aggiungi i contenuti.'
              : 'Le sezioni le caricano il dirigente o il DSGA.'}
          </div>
          {mayKeep ? (
            <button
              type="button"
              className="btn small"
              onClick={async () => {
                if (
                  await toast.run(
                    () => call('/transparency/sections/defaults', { method: 'POST', body: {} }),
                    'Sezioni caricate',
                  )
                )
                  void reload();
              }}
            >
              Carica le sezioni di legge
            </button>
          ) : null}
        </div>
      ) : (
        <div className="cols">
          <Block
            title="Sezioni"
            action={
              mayKeep ? (
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => setAddingSection(true)}
                >
                  Aggiungi
                </button>
              ) : null
            }
          >
            <ul className="plain" style={{ marginTop: 8 }}>
              {sections.map((s) => {
                const date = lastUpdate(s.id);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      className="nav-item"
                      aria-current={current?.id === s.id ? 'true' : undefined}
                      onClick={() => setSelected(s.id)}
                      style={{
                        width: '100%',
                        border: 0,
                        background: current?.id === s.id ? 'var(--hover)' : 'transparent',
                        paddingLeft: 8 + depth(s) * 16,
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <span>{s.title}</span>
                      <span className={`count${date ? '' : ' alert'}`}>
                        {date ? formatDate(date.slice(0, 10)) : 'vuota'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </Block>
          {current ? (
            <Block
              className="wide"
              title={current.title}
              hint={
                lastUpdate(current.id)
                  ? `Aggiornata il ${formatInstant(lastUpdate(current.id) ?? '')}`
                  : 'Mai aggiornata'
              }
              action={
                mayPublish ? (
                  <button type="button" className="btn small" onClick={() => setWriting({})}>
                    Aggiungi un contenuto
                  </button>
                ) : null
              }
            >
              <p className="label" style={{ marginTop: 8 }}>
                Percorso pubblico: <code>{current.slug}</code>
              </p>
              {live(current.id).length === 0 ? (
                <Empty title="Sezione senza contenuti.">
                  {mayPublish
                    ? 'Aggiungi un testo, un collegamento o un file con «Aggiungi un contenuto».'
                    : 'La aggiornano la segreteria e la presidenza.'}
                </Empty>
              ) : (
                <ul className="plain todo-list">
                  {live(current.id).map((i) => (
                    <ItemRow
                      key={i.id}
                      item={i}
                      mayPublish={mayPublish}
                      onReplace={() => setWriting({ replaces: i })}
                      onWithdraw={() => setWithdrawing(i)}
                      onDownload={async () => {
                        const files = await listAttachments(call, 'transparency_item', i.id);
                        const file = files.find((f) => !f.cancellation);
                        if (!file) throw new Error('Nessun file allegato a questo contenuto.');
                        await download(`/attachments/${file.id}/content`, file.filename);
                      }}
                    />
                  ))}
                </ul>
              )}
            </Block>
          ) : null}
        </div>
      )}

      {writing && current ? (
        <Dialog
          title={
            writing.replaces
              ? `Sostituisci «${writing.replaces.title}»`
              : `Nuovo contenuto in «${current.title}»`
          }
          wide
          onClose={() => setWriting(null)}
        >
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
              const ok = await toast.run(async () => {
                const item = await call('/transparency/items', {
                  method: 'POST',
                  schema: CreatedResponseSchema,
                  body: {
                    sectionId: current.id,
                    title: String(f.get('title')).trim(),
                    ...opt('body'),
                    ...opt('url'),
                    ...(writing.replaces ? { replacesId: writing.replaces.id } : {}),
                  },
                });
                if (file) await uploadAttachment(call, 'transparency_item', item.id, file);
              }, 'Sezione aggiornata');
              if (ok) {
                setWriting(null);
                void reload();
              }
            }}
          >
            <label className="field">
              Titolo
              <input
                name="title"
                required
                minLength={3}
                maxLength={500}
                defaultValue={writing.replaces?.title}
              />
            </label>
            <label className="field">
              Testo (facoltativo)
              <textarea name="body" maxLength={20000} defaultValue={writing.replaces?.body ?? ''} />
            </label>
            <label className="field">
              Collegamento (facoltativo)
              <input
                name="url"
                type="url"
                placeholder="https://"
                defaultValue={writing.replaces?.url ?? ''}
              />
            </label>
            <label className="field">
              File (facoltativo)
              <input type="file" name="file" />
            </label>
            {writing.replaces ? (
              <p className="label">
                Il contenuto attuale esce dalla pagina pubblica e resta nello storico.
              </p>
            ) : null}
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Pubblica
            </button>
          </form>
        </Dialog>
      ) : null}
      {addingSection ? (
        <Dialog title="Nuova sezione" onClose={() => setAddingSection(false)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const ok = await toast.run(
                () =>
                  call('/transparency/sections', {
                    method: 'POST',
                    body: {
                      slug: String(f.get('slug')).trim(),
                      title: String(f.get('title')).trim(),
                    },
                  }),
                'Sezione aggiunta',
              );
              if (ok) {
                setAddingSection(false);
                void reload();
              }
            }}
          >
            <label className="field">
              Percorso (la sezione madre deve esistere)
              <input name="slug" required placeholder="bilanci/bilancio-preventivo" />
            </label>
            <label className="field">
              Titolo
              <input name="title" required minLength={2} maxLength={300} />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Aggiungi
            </button>
          </form>
        </Dialog>
      ) : null}
      {withdrawing ? (
        <CancelDialog
          title={`Ritira «${withdrawing.title}»`}
          hint="Il contenuto esce dalla pagina pubblica e resta nello storico con il motivo."
          onClose={() => setWithdrawing(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/transparency/items/${withdrawing.id}/withdraw`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Contenuto ritirato',
              )
            ) {
              setWithdrawing(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

function ItemRow({
  item,
  mayPublish,
  onReplace,
  onWithdraw,
  onDownload,
}: {
  item: TransparencyItem;
  mayPublish: boolean;
  onReplace: () => void;
  onWithdraw: () => void;
  onDownload: () => Promise<void>;
}) {
  const toast = useToast();
  return (
    <li className="todo">
      <div className="what">
        {item.title}
        <small>
          Aggiornato il {formatInstant(item.publishedAt)} da {item.publishedByName}
          {item.replacesId ? ', sostituisce una versione precedente' : ''}
        </small>
        {item.body ? <p style={{ marginTop: 6, whiteSpace: 'pre-wrap' }}>{item.body}</p> : null}
        {item.url ? (
          <a href={item.url} target="_blank" rel="noreferrer">
            {item.url}
          </a>
        ) : null}
      </div>
      <div className="actions">
        <button
          type="button"
          className="btn small ghost"
          aria-label={`Scarica il file di «${item.title}»`}
          onClick={() => void onDownload().catch(toast.error)}
        >
          Scarica
        </button>
        {mayPublish ? (
          <>
            <button
              type="button"
              className="btn small line"
              aria-label={`Sostituisci «${item.title}»`}
              onClick={onReplace}
            >
              Sostituisci
            </button>
            <button
              type="button"
              className="btn small ghost"
              aria-label={`Ritira «${item.title}»`}
              onClick={onWithdraw}
            >
              Ritira
            </button>
          </>
        ) : null}
      </div>
    </li>
  );
}
