'use client';

import {
  type CompensationBudget,
  CompensationBudgetSchema,
  MOF_FUND_KINDS,
} from '@registro/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import {
  Block,
  Dialog,
  Empty,
  ErrorNote,
  Loading,
  Meter,
  PageHead,
  Scroll,
  Stat,
} from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { euro, formatDate, MOF_FUND_KIND_LABELS, parseEuro } from '@/lib/format';
import { ReportSettingsBlock, ReportSourcesDialog, reportSourcesText } from './report-sources';

type Fund = CompensationBudget['funds'][number];
type Line = Fund['lines'][number];
type Kind = (typeof MOF_FUND_KINDS)[number];
type Cancelling = { path: string; title: string; hint: string; done: string };

/**
 * The MOF budget of the school year, for the DSGA and the principal: the allocations of the
 * Ministry, their motivated variations and the split agreed in the integrative bargaining, with
 * what is left on each. A line beyond what is left is refused until a variation makes room.
 */
export default function MofPage() {
  const { call, can } = useSession();
  const toast = useToast();
  const { year, years, error: yearError, loading: yearLoading } = useCurrentYear();
  const [yearId, setYearId] = useState('');
  const [adding, setAdding] = useState(false);
  const [lineFor, setLineFor] = useState<Fund | null>(null);
  const [variationFor, setVariationFor] = useState<Fund | null>(null);
  const [cancelling, setCancelling] = useState<Cancelling | null>(null);
  const [sourcesFor, setSourcesFor] = useState<Line | null>(null);
  useEffect(() => {
    if (year && !yearId) setYearId(year.id);
  }, [year, yearId]);

  const allowed = can.has('compensation.manage');
  const { data, error, reload } = useLoad(
    async () =>
      yearId && allowed
        ? call(`/compensation?schoolYearId=${yearId}`, { schema: CompensationBudgetSchema })
        : null,
    [call, yearId, allowed],
  );

  if (!allowed)
    return (
      <Empty title="Il budget del MOF lo tengono il DSGA e il dirigente.">
        Chiedi in segreteria se ti serve un dato del fondo d’istituto.
      </Empty>
    );
  if (yearError) return <ErrorNote error={yearError} />;
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (yearLoading) return <Loading />;
  if (!year)
    return (
      <Empty title="Nessun anno scolastico.">
        Il budget è di un anno scolastico: la segreteria lo crea da «Anno e periodi».
      </Empty>
    );
  if (!data) return <Loading />;

  const t = data.totals;
  const done = () => {
    setAdding(false);
    setLineFor(null);
    setSourcesFor(null);
    setVariationFor(null);
    void reload();
  };

  return (
    <>
      <PageHead
        title="Fondo d’istituto (MOF)"
        subtitle="Le assegnazioni dell’anno e la ripartizione della contrattazione d’istituto, in lordo dipendente"
        aside={
          <div className="actions">
            {years.length > 1 ? (
              <SelectField
                label="Anno scolastico"
                hideLabel
                className="compact"
                value={yearId}
                onChange={setYearId}
                options={years.map((y) => [y.id, y.label] as const)}
              />
            ) : null}
            <button type="button" className="btn accent" onClick={() => setAdding(true)}>
              Aggiungi un’assegnazione
            </button>
          </div>
        }
      />
      <div className="stats" style={{ marginBottom: 16 }}>
        <Stat label="Budget, lordo dipendente" value={euro(t.budgetCents)} />
        <Stat label="Budget, lordo Stato" value={euro(t.budgetStateCents)} />
        <Stat label="Ripartito" value={euro(t.distributedCents)} />
        <Stat
          label="Disponibile"
          value={euro(t.availableCents)}
          tone={t.budgetCents > 0 && t.availableCents === 0 ? 'amber' : undefined}
        />
      </div>

      {data.funds.length === 0 ? (
        <Block title="Assegnazioni">
          <Empty title="Nessuna assegnazione per quest’anno.">
            Registra le voci del MOF comunicate dal Ministero (FIS, funzioni strumentali, incarichi
            specifici, ore eccedenti…) con «Aggiungi un’assegnazione».
          </Empty>
        </Block>
      ) : (
        data.funds.map((f) => (
          <FundBlock
            key={f.id}
            fund={f}
            onLine={() => setLineFor(f)}
            onVariation={() => setVariationFor(f)}
            onSources={setSourcesFor}
            onCancel={setCancelling}
          />
        ))
      )}
      <p className="label">
        Il lordo Stato aggiunge i contributi e l’IRAP a carico dello Stato (×{' '}
        {(data.stateGrossFactorThousandths / 1000).toLocaleString('it-IT')}). Da verificare con il
        DSGA.
      </p>

      {adding ? (
        <FundDialog schoolYearId={yearId} onClose={() => setAdding(false)} onDone={done} />
      ) : null}
      {lineFor ? (
        <LineDialog
          fund={lineFor}
          rates={data.ccnlRates}
          onClose={() => setLineFor(null)}
          onDone={done}
        />
      ) : null}
      <ReportSettingsBlock />
      {sourcesFor ? (
        <ReportSourcesDialog line={sourcesFor} onClose={() => setSourcesFor(null)} onDone={done} />
      ) : null}
      {variationFor ? (
        <VariationDialog fund={variationFor} onClose={() => setVariationFor(null)} onDone={done} />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={cancelling.title}
          hint={cancelling.hint}
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            const ok = await toast.run(
              () => call(cancelling.path, { method: 'POST', body: { reason } }),
              cancelling.done,
            );
            if (ok) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

function FundBlock({
  fund: f,
  onLine,
  onVariation,
  onSources,
  onCancel,
}: {
  fund: Fund;
  onLine: () => void;
  onVariation: () => void;
  onSources: (line: Line) => void;
  onCancel: (c: Cancelling) => void;
}) {
  const lines = f.lines.filter((l) => !l.cancelled);
  const variations = f.variations.filter((v) => !v.cancelled);
  const ratio = f.budgetCents > 0 ? f.distributedCents / f.budgetCents : 0;
  return (
    <Block
      title={f.title}
      hint={[MOF_FUND_KIND_LABELS[f.kind] ?? f.kind, f.reference]
        .filter((x) => x && x !== f.title)
        .join(' · ')}
      action={
        <>
          <button type="button" className="btn small" onClick={onVariation}>
            Variazione
          </button>
          <button type="button" className="btn small accent" onClick={onLine}>
            Aggiungi una voce
          </button>
        </>
      }
    >
      <div className="stats" style={{ margin: '12px 0' }}>
        <Stat label="Budget" value={euro(f.budgetCents)} />
        <Stat label="Lordo Stato" value={euro(f.budgetStateCents)} />
        <Stat label="Ripartito" value={euro(f.distributedCents)} />
        <Stat
          label="Disponibile"
          value={euro(f.availableCents)}
          tone={f.availableCents === 0 && f.budgetCents > 0 ? 'amber' : undefined}
        />
      </div>
      <Meter ratio={ratio} tone={ratio >= 1 ? 'amber' : undefined} />

      {lines.length === 0 ? (
        <p className="empty" style={{ marginTop: 12 }}>
          Nessuna voce: aggiungi le attività e le figure decise nella contrattazione d’istituto.
        </p>
      ) : (
        <Scroll style={{ marginTop: 12 }}>
          <table className="table">
            <caption className="sr-only">Voci della contrattazione su {f.title}</caption>
            <thead>
              <tr>
                <th scope="col">Attività o figura</th>
                <th scope="col">Calcolo</th>
                <th scope="col" className="r">
                  Lordo dipendente
                </th>
                <th scope="col" className="r">
                  Lordo Stato
                </th>
                <th scope="col">Ore dal registro</th>
                <th scope="col" className="r">
                  Azioni
                </th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}>
                  <th scope="row">{l.title}</th>
                  <td>
                    {l.basis === 'hourly' && l.hours !== null && l.hourlyRateCents !== null
                      ? `${l.hours} ore × ${euro(l.hourlyRateCents)}`
                      : 'Forfait'}
                  </td>
                  <td className="num r">{euro(l.amountCents)}</td>
                  <td className="num r">{euro(l.amountStateCents)}</td>
                  <td>{reportSourcesText(l.reportSources)}</td>
                  <td className="r">
                    <button
                      type="button"
                      className="btn ghost small"
                      onClick={() => onSources(l)}
                      aria-label={`Ore dal registro per «${l.title}»`}
                    >
                      Ore dal registro
                    </button>
                    <button
                      type="button"
                      className="btn ghost small"
                      onClick={() =>
                        onCancel({
                          path: `/compensation/lines/${l.id}/cancel`,
                          title: `Annulla la voce «${l.title}»`,
                          hint: 'Resta nel registro come annullata; il suo importo torna disponibile.',
                          done: 'Voce annullata',
                        })
                      }
                    >
                      Annulla<span className="sr-only"> la voce «{l.title}»</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scroll>
      )}

      {variations.length > 0 ? (
        <>
          <h3 className="label" style={{ marginTop: 16 }}>
            Variazioni (assegnato all’inizio: {euro(f.amountCents)})
          </h3>
          <ul className="plain todo-list">
            {variations.map((v) => (
              <li key={v.id} className="todo">
                <div className="what">
                  {v.deltaCents > 0 ? '+' : '−'}
                  {euro(Math.abs(v.deltaCents))}
                  <small>
                    {formatDate(v.createdAt.slice(0, 10))}: {v.reason}
                  </small>
                </div>
                <button
                  type="button"
                  className="btn ghost small"
                  onClick={() =>
                    onCancel({
                      path: `/compensation/variations/${v.id}/cancel`,
                      title: 'Annulla la variazione',
                      hint: 'Resta nel registro come annullata; il budget torna com’era prima.',
                      done: 'Variazione annullata',
                    })
                  }
                >
                  Annulla
                  <span className="sr-only">
                    {' '}
                    la variazione di {v.deltaCents > 0 ? '+' : '−'}
                    {euro(Math.abs(v.deltaCents))} del {formatDate(v.createdAt.slice(0, 10))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {lines.length === 0 ? (
        <button
          type="button"
          className="btn ghost small"
          style={{ marginTop: 8 }}
          onClick={() =>
            onCancel({
              path: `/compensation/funds/${f.id}/cancel`,
              title: `Annulla l’assegnazione «${f.title}»`,
              hint: 'Per un’assegnazione registrata per errore. Resta nel registro come annullata.',
              done: 'Assegnazione annullata',
            })
          }
        >
          Annulla l’assegnazione
        </button>
      ) : null}
    </Block>
  );
}

function EuroInput({ name, label, hint }: { name: string; label: string; hint?: string }) {
  return (
    <label className="field">
      {label}
      <input name={name} required inputMode="decimal" placeholder="Per esempio 12.500,00" />
      {hint ? <span className="hint">{hint}</span> : null}
    </label>
  );
}

function FundDialog({
  schoolYearId,
  onClose,
  onDone,
}: {
  schoolYearId: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [kind, setKind] = useState<Kind>('school_fund');
  const [problem, setProblem] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const amountCents = parseEuro(text('amount'));
    if (amountCents === null || amountCents <= 0) return setProblem('Scrivi l’importo in euro.');
    setProblem('');
    const ok = await toast.run(
      () =>
        call('/compensation/funds', {
          method: 'POST',
          body: {
            schoolYearId,
            kind,
            title: text('title'),
            amountCents,
            ...(text('reference') ? { reference: text('reference') } : {}),
          },
        }),
      'Assegnazione registrata',
    );
    if (ok) onDone();
  }

  return (
    <Dialog title="Aggiungi un’assegnazione" onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <SelectField
          label="Voce del MOF"
          value={kind}
          onChange={setKind}
          options={MOF_FUND_KINDS.map((k) => [k, MOF_FUND_KIND_LABELS[k] ?? k] as const)}
        />
        <label className="field">
          Nome
          <input
            name="title"
            required
            minLength={2}
            maxLength={200}
            defaultValue={MOF_FUND_KIND_LABELS[kind]}
            key={kind}
          />
        </label>
        <EuroInput name="amount" label="Importo, lordo dipendente" />
        <label className="field">
          Riferimento
          <input
            name="reference"
            maxLength={300}
            placeholder="Per esempio la nota del Ministero con l’assegnazione"
          />
        </label>
        {problem ? (
          <p className="callout red" role="alert">
            {problem}
          </p>
        ) : null}
        <button type="submit" className="btn accent">
          Registra l’assegnazione
        </button>
      </form>
    </Dialog>
  );
}

function LineDialog({
  fund,
  rates,
  onClose,
  onDone,
}: {
  fund: Fund;
  rates: CompensationBudget['ccnlRates'];
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [basis, setBasis] = useState<'hourly' | 'lump_sum'>('hourly');
  const [rate, setRate] = useState(rates[1]?.key ?? '');
  const [problem, setProblem] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    let body: Record<string, unknown>;
    if (basis === 'hourly') {
      const hours = Number(text('hours'));
      const hourlyRateCents = parseEuro(text('rate'));
      if (!Number.isInteger(hours) || hours <= 0) return setProblem('Scrivi le ore, intere.');
      if (hourlyRateCents === null || hourlyRateCents <= 0)
        return setProblem('Scrivi la tariffa oraria in euro.');
      body = { title: text('title'), basis, hours, hourlyRateCents };
    } else {
      const lumpSumCents = parseEuro(text('amount'));
      if (lumpSumCents === null || lumpSumCents <= 0)
        return setProblem('Scrivi l’importo in euro.');
      body = { title: text('title'), basis, lumpSumCents };
    }
    setProblem('');
    const ok = await toast.run(
      () => call(`/compensation/funds/${fund.id}/lines`, { method: 'POST', body }),
      'Voce aggiunta',
    );
    if (ok) onDone();
  }

  const preset = rates.find((r) => r.key === rate);
  return (
    <Dialog title={`Nuova voce su «${fund.title}»`} onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <label className="field">
          Attività o figura
          <input
            name="title"
            required
            minLength={2}
            maxLength={200}
            placeholder="Per esempio «Coordinatori di classe» o «Commissione orario»"
          />
        </label>
        <SelectField
          label="Compenso"
          value={basis}
          onChange={setBasis}
          options={[
            ['hourly', 'A ore'],
            ['lump_sum', 'Forfait'],
          ]}
        />
        {basis === 'hourly' ? (
          <>
            <SelectField
              label="Tariffa del contratto"
              value={rate}
              onChange={setRate}
              hint="Tariffe del CCNL in lordo dipendente: si possono cambiare"
              options={rates.map((r) => [r.key, `${r.label}, ${euro(r.cents)}`] as const)}
            />
            <div className="form-row">
              <label className="field">
                Ore
                <input name="hours" required inputMode="numeric" pattern="[0-9]+" />
              </label>
              <label className="field">
                Tariffa oraria
                <input
                  name="rate"
                  required
                  inputMode="decimal"
                  key={rate}
                  defaultValue={preset ? (preset.cents / 100).toFixed(2).replace('.', ',') : ''}
                />
              </label>
            </div>
          </>
        ) : (
          <EuroInput name="amount" label="Importo, lordo dipendente" />
        )}
        <p className="label">Disponibile su questa assegnazione: {euro(fund.availableCents)}.</p>
        {problem ? (
          <p className="callout red" role="alert">
            {problem}
          </p>
        ) : null}
        <button type="submit" className="btn accent">
          Aggiungi la voce
        </button>
      </form>
    </Dialog>
  );
}

function VariationDialog({
  fund,
  onClose,
  onDone,
}: {
  fund: Fund;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [sign, setSign] = useState<'plus' | 'minus'>('plus');
  const [problem, setProblem] = useState('');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const cents = parseEuro(text('amount'));
    if (cents === null || cents <= 0) return setProblem('Scrivi l’importo in euro.');
    setProblem('');
    const ok = await toast.run(
      () =>
        call(`/compensation/funds/${fund.id}/variations`, {
          method: 'POST',
          body: { deltaCents: sign === 'plus' ? cents : -cents, reason: text('reason') },
        }),
      'Variazione registrata',
    );
    if (ok) onDone();
  }

  return (
    <Dialog title={`Variazione di «${fund.title}»`} onClose={onClose}>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <SelectField
          label="Tipo"
          value={sign}
          onChange={setSign}
          options={[
            ['plus', 'In aumento'],
            ['minus', 'In diminuzione'],
          ]}
        />
        <EuroInput name="amount" label="Importo, lordo dipendente" />
        <label className="field">
          Motivo
          <textarea
            name="reason"
            required
            minLength={3}
            maxLength={1000}
            placeholder="Per esempio «Economie dell’anno precedente» o «Nuova assegnazione del Ministero»"
          />
        </label>
        <p className="label">
          Budget attuale {euro(fund.budgetCents)}, già ripartito {euro(fund.distributedCents)}: una
          diminuzione non può scendere sotto il ripartito.
        </p>
        {problem ? (
          <p className="callout red" role="alert">
            {problem}
          </p>
        ) : null}
        <button type="submit" className="btn accent">
          Registra la variazione
        </button>
      </form>
    </Dialog>
  );
}
