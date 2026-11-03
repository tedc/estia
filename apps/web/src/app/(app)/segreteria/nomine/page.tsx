'use client';

import {
  type Appointment,
  AppointmentSchema,
  CompensationBudgetSchema,
  STAFF_ASSIGNMENT_KINDS,
} from '@registro/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { APPOINTMENT_TONE, compensationOf } from '@/components/appointments';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import {
  APPOINTMENT_STATUS_LABELS,
  euro,
  formatDate,
  parseEuro,
  STAFF_ASSIGNMENT_KIND_LABELS,
  todayIso,
} from '@/lib/format';

type Line = { id: string; label: string; availableCents: number };

/**
 * The appointments (nomine) of the year on the MOF budget: the principal issues them, also to
 * several people at once, on a line of the bargaining; each person accepts or declines from the
 * personnel desk. The DSGA follows them here.
 */
export default function NominePage() {
  const { call, can } = useSession();
  const toast = useToast();
  const { year, years, error: yearError, loading: yearLoading } = useCurrentYear();
  const [yearId, setYearId] = useState('');
  const [issuing, setIssuing] = useState(false);
  const [revoking, setRevoking] = useState<Appointment | null>(null);
  useEffect(() => {
    if (year && !yearId) setYearId(year.id);
  }, [year, yearId]);
  const issues = can.has('appointments.issue');
  const allowed = issues || can.has('compensation.manage');

  const { data, error, reload } = useLoad(
    async () =>
      yearId && allowed
        ? Promise.all([
            call(`/appointments?schoolYearId=${yearId}`, { schema: z.array(AppointmentSchema) }),
            call(`/compensation?schoolYearId=${yearId}`, { schema: CompensationBudgetSchema }),
          ])
        : null,
    [call, yearId, allowed],
  );

  if (!allowed)
    return (
      <Empty title="Le nomine le firma il dirigente.">
        Le tue nomine sono nello «Sportello del personale», da accettare o rifiutare.
      </Empty>
    );
  if (yearError) return <ErrorNote error={yearError} />;
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (yearLoading) return <Loading />;
  if (!year)
    return (
      <Empty title="Nessun anno scolastico.">
        Le nomine sono di un anno scolastico: la segreteria lo crea da «Anno e periodi».
      </Empty>
    );
  if (!data) return <Loading />;
  const [appointments, budget] = data;
  const lines: Line[] = budget.funds.flatMap((f) =>
    f.lines
      .filter((l) => !l.cancelled)
      .map((l) => ({
        id: l.id,
        label: `${l.title} (${f.title})`,
        availableCents: l.amountCents - l.promisedCents,
      })),
  );
  const live = appointments.filter((a) => !a.cancelled);
  const waiting = live.filter((a) => a.status === 'issued').length;

  return (
    <>
      <PageHead
        title="Nomine"
        subtitle="Incarichi retribuiti con il fondo d’istituto: protocollati, accettati dal personale dal registro"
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
            {issues ? (
              <button
                type="button"
                className="btn accent"
                onClick={() => setIssuing(true)}
                disabled={lines.length === 0}
              >
                Nuove nomine
              </button>
            ) : null}
          </div>
        }
      />
      <div className="stats" style={{ marginBottom: 16 }}>
        <Stat label="Da accettare" value={waiting} tone={waiting ? 'amber' : undefined} />
        <Stat label="Accettate" value={live.filter((a) => a.status === 'accepted').length} />
        <Stat label="Rifiutate" value={live.filter((a) => a.status === 'declined').length} />
        <Stat label="Impegnato" value={euro(budget.totals.committedCents)} />
      </div>
      <Block title="Nomine dell’anno" hint={`${appointments.length}`}>
        {appointments.length === 0 ? (
          <Empty title="Nessuna nomina per quest’anno.">
            {lines.length === 0
              ? 'Prima il DSGA registra il budget e le voci della contrattazione in «Fondo d’istituto (MOF)».'
              : issues
                ? 'Prepara le nomine con «Nuove nomine»: anche tutte insieme, per esempio per i coordinatori.'
                : 'Le nomine le prepara e le firma il dirigente.'}
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Persona</th>
                  <th scope="col">Incarico</th>
                  <th scope="col">Compenso previsto</th>
                  <th scope="col">Stato</th>
                  <th scope="col">Protocollo</th>
                  {issues ? (
                    <th scope="col" className="r">
                      Azioni
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {appointments.map((a) => (
                  <tr key={a.id}>
                    <th scope="row">{a.displayName}</th>
                    <td>
                      {a.title}
                      <span className="muted"> · {a.lineTitle}</span>
                    </td>
                    <td>{compensationOf(a)}</td>
                    <td>
                      {a.cancelled ? (
                        <span className="tag" title={a.cancellationReason ?? undefined}>
                          Revocata
                        </span>
                      ) : (
                        <span className={`tag ${APPOINTMENT_TONE[a.status] ?? ''}`}>
                          {APPOINTMENT_STATUS_LABELS[a.status]}
                        </span>
                      )}
                      {a.status === 'issued' && !a.cancelled ? (
                        <small className="muted"> entro il {formatDate(a.respondBy)}</small>
                      ) : null}
                      {a.declineReason ? (
                        <small className="muted"> · {a.declineReason}</small>
                      ) : null}
                    </td>
                    <td className="num">{a.protocolSignature}</td>
                    {issues ? (
                      <td className="r">
                        {a.cancelled || a.status === 'declined' ? null : (
                          <button
                            type="button"
                            className="btn ghost small"
                            onClick={() => setRevoking(a)}
                          >
                            Revoca
                          </button>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
      </Block>

      {issuing ? (
        <IssueDialog
          lines={lines}
          rates={budget.ccnlRates}
          yearBounds={{ startsOn: year.startsOn, endsOn: year.endsOn }}
          onClose={() => setIssuing(false)}
          onDone={() => {
            setIssuing(false);
            void reload();
          }}
        />
      ) : null}
      {revoking ? (
        <CancelDialog
          title={`Revoca la nomina di ${revoking.displayName}`}
          hint="Resta nel registro come revocata; se era accettata, l’incarico esce dall’organigramma e il compenso torna disponibile."
          onClose={() => setRevoking(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/appointments/${revoking.id}/cancel`, { method: 'POST', body: { reason } }),
                'Nomina revocata',
              )
            ) {
              setRevoking(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}

/** Appointments alike for several people: the line, the duties, the period, the compensation. */
function IssueDialog({
  lines,
  rates,
  yearBounds,
  onClose,
  onDone,
}: {
  lines: Line[];
  rates: { key: string; label: string; cents: number }[];
  yearBounds: { startsOn: string; endsOn: string };
  onClose: () => void;
  onDone: () => void;
}) {
  const { call, directory } = useSession();
  const toast = useToast();
  const [lineId, setLineId] = useState(lines[0]?.id ?? '');
  const [basis, setBasis] = useState<'hourly' | 'lump_sum'>('lump_sum');
  const [kind, setKind] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const [filter, setFilter] = useState('');
  const [problem, setProblem] = useState('');
  const today = todayIso();
  const staff = [
    ...new Map(
      (directory?.members ?? [])
        .filter((m) => m.role !== 'guardian' && m.role !== 'student')
        .map((m) => [m.userId, m.displayName] as const),
    ),
  ].sort((a, b) => a[1].localeCompare(b[1], 'it'));
  const shown = staff.filter(([, name]) => name.toLowerCase().includes(filter.toLowerCase()));
  const line = lines.find((l) => l.id === lineId);
  const defaultRate = rates.find((r) => r.key === 'teacher_other');

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    if (chosen.length === 0) return setProblem('Scegli almeno una persona.');
    let pay: Record<string, unknown>;
    if (basis === 'hourly') {
      const hours = Number(text('hours'));
      const hourlyRateCents = parseEuro(text('rate'));
      if (!Number.isInteger(hours) || hours <= 0) return setProblem('Scrivi le ore, intere.');
      if (hourlyRateCents === null || hourlyRateCents <= 0)
        return setProblem('Scrivi la tariffa oraria in euro.');
      pay = { basis, hours, hourlyRateCents };
    } else {
      const lumpSumCents = parseEuro(text('amount'));
      if (lumpSumCents === null || lumpSumCents <= 0)
        return setProblem('Scrivi l’importo in euro.');
      pay = { basis, lumpSumCents };
    }
    setProblem('');
    const ok = await toast.run(
      () =>
        call('/appointments', {
          method: 'POST',
          body: {
            lineId,
            userIds: chosen,
            title: text('title'),
            duties: text('duties'),
            startsOn: text('startsOn'),
            endsOn: text('endsOn'),
            respondBy: text('respondBy'),
            ...pay,
            ...(kind ? { assignmentKind: kind } : {}),
          },
        }),
      chosen.length === 1 ? 'Nomina protocollata e inviata' : 'Nomine protocollate e inviate',
    );
    if (ok) onDone();
  }

  return (
    <Dialog title="Nuove nomine" onClose={onClose} wide>
      <form className="form" onSubmit={(e) => void submit(e)}>
        <SelectField
          label="Voce del budget"
          value={lineId}
          onChange={setLineId}
          hint={line ? `Ancora da assegnare: ${euro(line.availableCents)}` : undefined}
          options={lines.map((l) => [l.id, l.label] as const)}
        />
        <label className="field">
          Incarico
          <input
            name="title"
            required
            minLength={2}
            maxLength={200}
            placeholder="Per esempio «Coordinatore di classe»"
          />
        </label>
        <label className="field">
          Compiti
          <textarea
            name="duties"
            required
            minLength={3}
            maxLength={5000}
            placeholder="Cosa dovrà fare, come lo leggerà chi riceve la nomina"
          />
        </label>
        <div className="form-row">
          <DateField
            name="startsOn"
            label="Dal"
            required
            defaultValue={today > yearBounds.startsOn ? yearBounds.startsOn : today}
            min={yearBounds.startsOn}
            max={yearBounds.endsOn}
          />
          <DateField
            name="endsOn"
            label="Al"
            required
            defaultValue={yearBounds.endsOn}
            min={yearBounds.startsOn}
            max={yearBounds.endsOn}
          />
          <DateField name="respondBy" label="Risposta entro il" required min={today} />
        </div>
        <SelectField
          label="Compenso"
          value={basis}
          onChange={setBasis}
          options={[
            ['lump_sum', 'Forfait'],
            ['hourly', 'A ore'],
          ]}
        />
        {basis === 'hourly' ? (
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
                defaultValue={
                  defaultRate ? (defaultRate.cents / 100).toFixed(2).replace('.', ',') : ''
                }
              />
            </label>
          </div>
        ) : (
          <label className="field">
            Importo per persona, lordo dipendente
            <input name="amount" required inputMode="decimal" placeholder="Per esempio 300,00" />
          </label>
        )}
        <SelectField
          label="Nell’organigramma"
          value={kind}
          onChange={setKind}
          hint="Accettata la nomina, l’incarico compare nell’organigramma"
          options={[
            ['', 'No'],
            ...STAFF_ASSIGNMENT_KINDS.filter((k) => k !== 'site_head' && k !== 'pcto_tutor').map(
              (k) => [k, STAFF_ASSIGNMENT_KIND_LABELS[k] ?? k] as const,
            ),
          ]}
        />
        <fieldset className="field">
          <legend>Persone ({chosen.length} scelte)</legend>
          <input
            type="search"
            aria-label="Cerca una persona"
            placeholder="Cerca per nome"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <div style={{ maxHeight: 200, overflowY: 'auto', display: 'grid', gap: 4, marginTop: 8 }}>
            {shown.map(([id, name]) => (
              <Checkbox
                key={id}
                checked={chosen.includes(id)}
                onChange={(on) => setChosen((c) => (on ? [...c, id] : c.filter((x) => x !== id)))}
              >
                {name}
              </Checkbox>
            ))}
          </div>
        </fieldset>
        {problem ? (
          <p className="callout red" role="alert">
            {problem}
          </p>
        ) : null}
        <p className="label">
          Ogni nomina si protocolla da sola, riservata alla persona, che la riceve nel registro.
        </p>
        <button type="submit" className="btn accent">
          Firma e invia {chosen.length > 1 ? `${chosen.length} nomine` : 'la nomina'}
        </button>
      </form>
    </Dialog>
  );
}
