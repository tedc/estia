'use client';

import { ArrowDownIcon, ArrowUpIcon } from '@phosphor-icons/react';
import { TEXTBOOK_LOAN_CRITERIA, TextbookLoanSettingsSchema } from '@registro/contracts';
import { useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { TEXTBOOK_LOAN_CRITERION_LABELS } from '@/lib/format';

type Criterion = (typeof TEXTBOOK_LOAN_CRITERIA)[number];

const MONTHS = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
] as const;

const move = <T,>(list: readonly T[], index: number, by: -1 | 1): T[] => {
  const next = [...list];
  const [item] = next.splice(index, 1);
  if (item !== undefined) next.splice(index + by, 0, item);
  return next;
};

/**
 * How this school lends its books (comodato d'uso), as its bodies deliberated: the criteria of
 * the ranking in their order, the ISEE above which a request is not admitted and what happens to
 * a request without it, the day books go
 * back by. The register only suggests a start; the presidenza decides.
 */
export function LoanSettingsBlock({ onChanged }: { onChanged: () => void }) {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/textbook-loan-settings', { schema: TextbookLoanSettingsSchema }),
    [call],
  );
  const [criteria, setCriteria] = useState<Criterion[] | null>(null);
  useEffect(() => setCriteria(data ? [...data.criteria] : null), [data]);
  const edit = can.presidenza;
  const unused = TEXTBOOK_LOAN_CRITERIA.filter((c) => !criteria?.includes(c));
  const label = (c: string) => TEXTBOOK_LOAN_CRITERION_LABELS[c]?.label ?? c;

  async function save(form: HTMLFormElement) {
    if (!criteria) return;
    const f = new FormData(form);
    const isee = String(f.get('isee') ?? '')
      .trim()
      .replace(/\./g, '')
      .replace(',', '.');
    const body = {
      criteria,
      iseeMaxCents: isee === '' ? null : Math.round(Number(isee) * 100),
      missingIsee: f.get('missingIsee') === 'last' ? 'last' : 'exclude',
      returnBy: `${f.get('month')}-${f.get('day')}`,
    };
    const ok = await toast.run(
      () => call('/school/textbook-loan-settings', { method: 'POST', body }),
      'Criteri del comodato salvati',
    );
    if (ok) {
      void reload();
      onChanged();
    }
  }

  return (
    <Block
      title="Criteri del comodato"
      hint="Come deliberati dagli organi della scuola: la graduatoria li applica dal primo all’ultimo"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data || !criteria ? (
        <Loading rows={3} />
      ) : (
        <form
          key={JSON.stringify(data)}
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            void save(e.currentTarget);
          }}
        >
          {criteria.length === 0 ? (
            <Empty title="Nessun criterio in uso.">
              Le domande restano nell’ordine di arrivo: aggiungi i criteri deliberati dalla scuola.
            </Empty>
          ) : (
            <ol className="plain todo-list" aria-label="Criteri in uso, dal primo all’ultimo">
              {criteria.map((c, i) => (
                <li key={c} className="todo">
                  <strong style={{ minWidth: 28 }}>{i + 1}.</strong>
                  <div className="what">
                    {label(c)}
                    <small>{TEXTBOOK_LOAN_CRITERION_LABELS[c]?.hint}</small>
                  </div>
                  {edit ? (
                    <div className="actions">
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Sposta su: ${label(c)}`}
                        disabled={i === 0}
                        onClick={() => setCriteria(move(criteria, i, -1))}
                      >
                        <ArrowUpIcon size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Sposta giù: ${label(c)}`}
                        disabled={i === criteria.length - 1}
                        onClick={() => setCriteria(move(criteria, i, 1))}
                      >
                        <ArrowDownIcon size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Non usare: ${label(c)}`}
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
              <p className="label">Non in uso</p>
              <ul className="plain todo-list">
                {unused.map((c) => (
                  <li key={c} className="todo">
                    <div className="what">
                      {label(c)}
                      <small>{TEXTBOOK_LOAN_CRITERION_LABELS[c]?.hint}</small>
                    </div>
                    {edit ? (
                      <button
                        type="button"
                        className="btn small line"
                        aria-label={`Usa: ${label(c)}`}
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
          <label className="field">
            Soglia ISEE in euro (vuoto = nessuna)
            <input
              name="isee"
              inputMode="decimal"
              defaultValue={
                data.iseeMaxCents === null ? '' : String(data.iseeMaxCents / 100).replace('.', ',')
              }
              aria-describedby="isee-hint"
            />
          </label>
          <p id="isee-hint" className="label">
            Con una soglia, chi la supera non entra in graduatoria.
          </p>
          <SelectField
            label="Con la soglia, una domanda senza ISEE"
            name="missingIsee"
            defaultValue={data.missingIsee}
            options={[
              ['exclude', 'Non entra in graduatoria'],
              ['last', 'Entra in graduatoria, dopo chi ha dichiarato l’ISEE'],
            ]}
          />
          <fieldset className="form-row">
            <legend className="label">I libri si restituiscono entro il</legend>
            <SelectField
              label="Giorno"
              name="day"
              defaultValue={data.returnBy.slice(3)}
              options={Array.from({ length: 31 }, (_, i) => {
                const d = String(i + 1).padStart(2, '0');
                return [d, String(i + 1)] as const;
              })}
            />
            <SelectField
              label="Mese"
              name="month"
              defaultValue={data.returnBy.slice(0, 2)}
              options={MONTHS.map((m, i) => [String(i + 1).padStart(2, '0'), m] as const)}
            />
          </fieldset>
          <button
            type="submit"
            className="btn small"
            style={{ width: 'fit-content' }}
            disabled={!edit}
          >
            Salva
          </button>
        </form>
      )}
    </Block>
  );
}
