'use client';

import { ArrowDownIcon, ArrowUpIcon, NotePencilIcon } from '@phosphor-icons/react';
import { type NoteCategory, NoteCategoryListSchema } from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { NOTE_KIND_LABELS } from '@/lib/format';

const move = <T,>(list: readonly T[], index: number, by: -1 | 1): T[] => {
  const next = [...list];
  const [item] = next.splice(index, 1);
  if (item !== undefined) next.splice(index + by, 0, item);
  return next;
};

/**
 * The school's own categories of note (merit, missing homework or materials, information only…):
 * the presidenza names them, puts them in order, says whether they count as disciplinary and
 * whether families see them by default. The register only suggests a starting point.
 */
export function NoteCategoriesBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const [editing, setEditing] = useState<NoteCategory | 'new' | null>(null);
  const { data, error, reload } = useLoad(
    () => call('/note-categories', { schema: NoteCategoryListSchema }),
    [call],
  );
  const edit = can.presidenza;
  const inUse = (data ?? []).filter((c) => !c.archived);
  const archived = (data ?? []).filter((c) => c.archived);

  async function run(work: () => Promise<unknown>, message: string) {
    if (await toast.run(work, message)) {
      setEditing(null);
      void reload();
    }
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget);
    const choices = {
      label: String(f.get('label') ?? '').trim(),
      countsForRisk: f.get('countsForRisk') === 'on',
      visibleToFamily: f.get('visibleToFamily') === 'on',
    };
    await run(
      () =>
        editing === 'new'
          ? call('/note-categories', {
              method: 'POST',
              body: { ...choices, baseKind: String(f.get('baseKind')) },
            })
          : call(`/note-categories/${editing.id}`, { method: 'POST', body: choices }),
      editing === 'new' ? 'Categoria aggiunta' : 'Categoria salvata',
    );
  }

  const reorder = (index: number, by: -1 | 1) =>
    run(
      () =>
        call('/note-categories/order', {
          method: 'POST',
          body: { ids: move(inUse, index, by).map((c) => c.id) },
        }),
      'Ordine salvato',
    );

  return (
    <Block
      title="Categorie di nota"
      hint="I docenti le scelgono quando scrivono una nota, in quest’ordine"
      action={
        edit ? (
          <button type="button" className="btn small line" onClick={() => setEditing('new')}>
            Aggiungi una categoria
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : inUse.length === 0 ? (
        <Empty title="La scuola non ha ancora categorie di nota.">
          Senza categorie i docenti scelgono tra nota disciplinare e didattica. Aggiungi le
          categorie della scuola (note di merito, compiti o materiale mancanti, annotazioni solo
          informative…)
          {edit ? (
            <>
              {' '}
              oppure parti dalle due del registro e cambiale.{' '}
              <button
                type="button"
                className="btn small line"
                onClick={() =>
                  void run(
                    () => call('/note-categories/suggested', { method: 'POST', body: {} }),
                    'Categorie suggerite aggiunte',
                  )
                }
              >
                Usa le categorie suggerite
              </button>
            </>
          ) : (
            '.'
          )}
        </Empty>
      ) : (
        <ol className="plain todo-list">
          {inUse.map((c, i) => (
            <li key={c.id} className="todo">
              <strong style={{ minWidth: 28 }}>{i + 1}.</strong>
              <div className="what">
                {c.label}
                <small>
                  {NOTE_KIND_LABELS[c.baseKind] ?? c.baseKind},{' '}
                  {c.countsForRisk ? 'conta come disciplinare' : 'non conta come disciplinare'},{' '}
                  {c.visibleToFamily ? 'visibile alle famiglie' : 'non visibile alle famiglie'}
                </small>
              </div>
              {edit ? (
                <div className="actions">
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Sposta su: ${c.label}`}
                    disabled={i === 0}
                    onClick={() => void reorder(i, -1)}
                  >
                    <ArrowUpIcon size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Sposta giù: ${c.label}`}
                    disabled={i === inUse.length - 1}
                    onClick={() => void reorder(i, 1)}
                  >
                    <ArrowDownIcon size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Modifica ${c.label}`}
                    onClick={() => setEditing(c)}
                  >
                    <NotePencilIcon size={14} aria-hidden="true" /> Modifica
                  </button>
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Metti fuori uso ${c.label}`}
                    onClick={() =>
                      void run(
                        () =>
                          call(`/note-categories/${c.id}/archive`, { method: 'POST', body: {} }),
                        'Categoria fuori uso',
                      )
                    }
                  >
                    Fuori uso
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}
      {archived.length > 0 ? (
        <p className="label" style={{ marginTop: 12 }}>
          Fuori uso (le note già scritte la conservano): {archived.map((c) => c.label).join(', ')}
        </p>
      ) : null}
      {editing ? (
        <Dialog
          title={editing === 'new' ? 'Nuova categoria di nota' : 'Modifica la categoria'}
          onClose={() => setEditing(null)}
        >
          <form className="form" onSubmit={save}>
            <label className="field">
              Nome
              <input
                name="label"
                defaultValue={editing === 'new' ? '' : editing.label}
                maxLength={60}
                required
              />
            </label>
            {editing === 'new' ? (
              <SelectField
                label="Tipo della nota nel registro"
                hint="Non si cambia dopo: le note già scritte conservano il loro tipo"
                name="baseKind"
                defaultValue="didactic"
                options={[
                  ['didactic', 'Didattica'],
                  ['disciplinary', 'Disciplinare'],
                ]}
              />
            ) : null}
            <Checkbox
              name="countsForRisk"
              defaultChecked={editing === 'new' ? false : editing.countsForRisk}
            >
              Conta come disciplinare (rischio di abbandono, provvedimenti disciplinari)
            </Checkbox>
            <Checkbox
              name="visibleToFamily"
              defaultChecked={editing === 'new' ? true : editing.visibleToFamily}
            >
              Visibile alle famiglie, se il docente non sceglie diversamente
            </Checkbox>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setEditing(null)}>
                Annulla
              </button>
              <button type="submit" className="btn accent">
                {editing === 'new' ? 'Aggiungi' : 'Salva'}
              </button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </Block>
  );
}
