'use client';

import { ArrowDownIcon, ArrowUpIcon } from '@phosphor-icons/react';
import {
  AvailabilityTypeListSchema,
  COVER_CRITERIA,
  CoverSettingsSchema,
} from '@registro/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { COVER_CRITERION_LABELS } from '@/lib/format';

type Criterion = (typeof COVER_CRITERIA)[number];

const move = <T,>(list: readonly T[], index: number, by: -1 | 1): T[] => {
  const next = [...list];
  const [item] = next.splice(index, 1);
  if (item !== undefined) next.splice(index + by, 0, item);
  return next;
};

/**
 * How this school ranks who can take an hour: its criteria in its order, and its own types of
 * hour at disposal in order. Nothing here is fixed by the register: the presidenza decides, the
 * register only suggests a starting point.
 */
export function CoverSettingsBlock({ onChanged }: { onChanged: () => void }) {
  return (
    <>
      <CriteriaBlock onChanged={onChanged} />
      <TypesBlock onChanged={onChanged} />
    </>
  );
}

function CriteriaBlock({ onChanged }: { onChanged: () => void }) {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/cover-settings', { schema: CoverSettingsSchema }),
    [call],
  );
  const [criteria, setCriteria] = useState<Criterion[] | null>(null);
  const [moved, setMoved] = useState('');
  useEffect(() => setCriteria(data ? [...data.criteria] : null), [data]);
  const edit = can.presidenza;
  const unused = COVER_CRITERIA.filter((c) => !criteria?.includes(c));
  const changed = Boolean(data) && criteria !== null && criteria.join() !== data?.criteria.join();

  /**
   * Moves a criterion and says where it went («Stesso plesso spostato al 3° posto»): the new
   * place is not only seen (WCAG 4.1.3). Focus follows the criterion when its button is gone.
   */
  function shift(button: HTMLButtonElement, index: number, by: -1 | 1) {
    if (!criteria) return;
    const c = criteria[index];
    if (c === undefined) return;
    setCriteria(move(criteria, index, by));
    setMoved(`${COVER_CRITERION_LABELS[c]?.label ?? c} spostato al ${index + by + 1}° posto`);
    const label = button.getAttribute('aria-label');
    requestAnimationFrame(() => {
      const same = label
        ? document.querySelector<HTMLButtonElement>(`button[aria-label="${CSS.escape(label)}"]`)
        : null;
      if (same && !same.disabled) same.focus();
      else
        document
          .querySelector<HTMLButtonElement>(
            `button[aria-label="${CSS.escape(`Sposta ${by < 0 ? 'giù' : 'su'}: ${COVER_CRITERION_LABELS[c]?.label ?? c}`)}"]`,
          )
          ?.focus();
    });
  }

  async function save() {
    if (!criteria) return;
    const ok = await toast.run(
      () => call('/school/cover-settings', { method: 'POST', body: { criteria } }),
      'Criteri salvati',
    );
    if (ok) {
      void reload();
      onChanged();
    }
  }

  return (
    <Block
      title="Criteri delle supplenze"
      hint="Il cruscotto propone i docenti con questi criteri, dal primo all’ultimo"
      action={
        edit && changed ? (
          <button type="button" className="btn small accent" onClick={() => void save()}>
            Salva i criteri
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      <p role="status" className="sr-only">
        {moved}
      </p>
      {!criteria ? (
        <Loading rows={3} />
      ) : (
        <>
          {criteria.length === 0 ? (
            <Empty title="Nessun criterio in uso.">
              Il cruscotto elenca i docenti liberi senza un ordine: aggiungi i criteri della scuola.
            </Empty>
          ) : (
            <ol className="plain todo-list">
              {criteria.map((c, i) => (
                <li key={c} className="todo">
                  <strong style={{ minWidth: 28 }}>{i + 1}.</strong>
                  <div className="what">
                    {COVER_CRITERION_LABELS[c]?.label ?? c}
                    <small>{COVER_CRITERION_LABELS[c]?.hint}</small>
                  </div>
                  {edit ? (
                    <div className="actions">
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Sposta su: ${COVER_CRITERION_LABELS[c]?.label ?? c}`}
                        disabled={i === 0}
                        onClick={(e) => shift(e.currentTarget, i, -1)}
                      >
                        <ArrowUpIcon size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Sposta giù: ${COVER_CRITERION_LABELS[c]?.label ?? c}`}
                        disabled={i === criteria.length - 1}
                        onClick={(e) => shift(e.currentTarget, i, 1)}
                      >
                        <ArrowDownIcon size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Non usare: ${COVER_CRITERION_LABELS[c]?.label ?? c}`}
                        onClick={() => setCriteria(criteria.filter((x) => x !== c))}
                      >
                        Non usare
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          )}
          {unused.length > 0 ? (
            <>
              <p className="label" style={{ marginTop: 12 }}>
                Non in uso
              </p>
              <ul className="plain todo-list">
                {unused.map((c) => (
                  <li key={c} className="todo">
                    <div className="what">
                      {COVER_CRITERION_LABELS[c]?.label ?? c}
                      <small>{COVER_CRITERION_LABELS[c]?.hint}</small>
                    </div>
                    {edit ? (
                      <button
                        type="button"
                        className="btn small line"
                        aria-label={`Usa: ${COVER_CRITERION_LABELS[c]?.label ?? c}`}
                        onClick={() => setCriteria([...criteria, c])}
                      >
                        Usa
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </Block>
  );
}

function TypesBlock({ onChanged }: { onChanged: () => void }) {
  const { call, can } = useSession();
  const toast = useToast();
  const [editing, setEditing] = useState<{ id: string | null; name: string } | null>(null);
  const { data, error, reload } = useLoad(
    () => call('/availability-types', { schema: AvailabilityTypeListSchema }),
    [call],
  );
  const edit = can.presidenza;
  const inUse = (data ?? []).filter((t) => !t.archived);
  const archived = (data ?? []).filter((t) => t.archived);
  const done = () => {
    setEditing(null);
    void reload();
    onChanged();
  };

  async function run(work: () => Promise<unknown>, message: string) {
    if (await toast.run(work, message)) done();
  }

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const name = String(new FormData(e.currentTarget).get('name') ?? '').trim();
    await run(
      () =>
        call(editing.id ? `/availability-types/${editing.id}` : '/availability-types', {
          method: 'POST',
          body: { name },
        }),
      editing.id ? 'Tipo rinominato' : 'Tipo aggiunto',
    );
  }

  const reorder = (index: number, by: -1 | 1) =>
    run(
      () =>
        call('/availability-types/order', {
          method: 'POST',
          body: { ids: move(inUse, index, by).map((t) => t.id) },
        }),
      // The new place, said: the order is not only seen (WCAG 4.1.3).
      `${inUse[index]?.name ?? 'Tipo'} spostato al ${index + by + 1}° posto`,
    );

  return (
    <Block
      title="Tipi di ora a disposizione"
      hint="Li decide la scuola; con il criterio «Ore a disposizione» contano in quest’ordine"
      action={
        edit ? (
          <button
            type="button"
            className="btn small line"
            onClick={() => setEditing({ id: null, name: '' })}
          >
            Aggiungi un tipo
          </button>
        ) : null
      }
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={2} />
      ) : inUse.length === 0 ? (
        <Empty title="La scuola non ha ancora tipi di ora a disposizione.">
          Senza tipi, ogni ora a disposizione vale come le altre. Aggiungi i tipi della scuola
          (potenziamento, progetti, ore «D» del sostegno…)
          {edit ? (
            <>
              {' '}
              oppure parti da quelli suggeriti e cambiali.{' '}
              <button
                type="button"
                className="btn small line"
                onClick={() =>
                  void run(
                    () => call('/availability-types/suggested', { method: 'POST', body: {} }),
                    'Tipi suggeriti aggiunti',
                  )
                }
              >
                Usa i tipi suggeriti
              </button>
            </>
          ) : (
            '.'
          )}
        </Empty>
      ) : (
        <ol className="plain todo-list">
          {inUse.map((t, i) => (
            <li key={t.id} className="todo">
              <strong style={{ minWidth: 28 }}>{i + 1}.</strong>
              <div className="what">{t.name}</div>
              {edit ? (
                <div className="actions">
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Sposta su: ${t.name}`}
                    disabled={i === 0}
                    onClick={() => void reorder(i, -1)}
                  >
                    <ArrowUpIcon size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Sposta giù: ${t.name}`}
                    disabled={i === inUse.length - 1}
                    onClick={() => void reorder(i, 1)}
                  >
                    <ArrowDownIcon size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Rinomina ${t.name}`}
                    onClick={() => setEditing({ id: t.id, name: t.name })}
                  >
                    Rinomina
                  </button>
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Metti fuori uso ${t.name}`}
                    onClick={() =>
                      void run(
                        () =>
                          call(`/availability-types/${t.id}/archive`, { method: 'POST', body: {} }),
                        'Tipo fuori uso',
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
          Fuori uso (le loro ore valgono come ore senza tipo):{' '}
          {archived.map((t) => t.name).join(', ')}
        </p>
      ) : null}
      {editing ? (
        <Dialog
          title={editing.id ? 'Rinomina il tipo' : 'Nuovo tipo di ora a disposizione'}
          onClose={() => setEditing(null)}
        >
          <form className="form" onSubmit={save}>
            <label className="field">
              Nome
              <input name="name" defaultValue={editing.name} maxLength={60} required />
            </label>
            <div className="actions">
              <button type="button" className="btn ghost" onClick={() => setEditing(null)}>
                Annulla
              </button>
              <button type="submit" className="btn accent">
                {editing.id ? 'Rinomina' : 'Aggiungi'}
              </button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </Block>
  );
}
