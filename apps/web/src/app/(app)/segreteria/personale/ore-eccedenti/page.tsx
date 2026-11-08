'use client';

import { DownloadSimpleIcon, FloppyDiskIcon } from '@phosphor-icons/react';
import {
  ExtraHoursReportSchema,
  type ExtraHoursRow,
  ExtraHoursSettingsSchema,
  SUPPORT_COURSE_KINDS,
} from '@registro/contracts';
import { type FormEvent, useMemo, useState } from 'react';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { hours, SUPPORT_KIND_LABELS, todayIso } from '@/lib/format';

const MONTH_NAMES = [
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
];

const monthLabel = (month: string) =>
  `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** The months of the school year, YYYY-MM. */
function monthsOf(startsOn: string, endsOn: string): string[] {
  const months: string[] = [];
  let y = Number(startsOn.slice(0, 4));
  let m = Number(startsOn.slice(5, 7));
  const last = endsOn.slice(0, 7);
  for (;;) {
    const month = `${y}-${String(m).padStart(2, '0')}`;
    if (month > last) break;
    months.push(month);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return months;
}

const UNIT_OPTIONS = [
  ['lesson', 'Un’ora per supplenza, qualunque sia la durata dell’ora'],
  ['minutes', 'I minuti della lezione firmata (ore da 50 minuti = 50 minuti)'],
] as const;

/**
 * Ore eccedenti e attività aggiuntive (PERS-14): for each teacher and month, what the register
 * already knows (signed substitutions not done to recover owed hours, meetings of recovery
 * courses and help desks), counted by the API with the school's rules; the office exports it.
 */
export default function ExtraHoursPage() {
  const { call, can, download } = useSession();
  const toast = useToast();
  const { year, error: yearError, loading: yearLoading } = useCurrentYear();
  const months = useMemo(() => (year ? monthsOf(year.startsOn, year.endsOn) : []), [year]);
  const thisMonth = todayIso().slice(0, 7);
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const from = range?.from ?? months[0] ?? thisMonth;
  const to =
    range?.to ??
    (months.includes(thisMonth) ? thisMonth : (months[months.length - 1] ?? thisMonth));
  const [person, setPerson] = useState('all');

  const { data, error, reload } = useLoad(async () => {
    if (!year) return null;
    const [report, settings] = await Promise.all([
      call(`/staff-extra-hours?from=${from}&to=${to}`, { schema: ExtraHoursReportSchema }),
      call('/school/extra-hours-settings', { schema: ExtraHoursSettingsSchema }),
    ]);
    return { report, settings };
  }, [call, year, from, to]);

  async function saveSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const ok = await toast.run(
      () =>
        call('/school/extra-hours-settings', {
          method: 'POST',
          body: {
            supportKinds: f.getAll('supportKinds').map(String),
            substitutionUnit: String(f.get('substitutionUnit')),
          },
        }),
      'Regola salvata',
    );
    if (ok) void reload();
  }

  if (yearError) return <ErrorNote error={yearError} />;
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!year && !yearLoading)
    return (
      <Empty title="Nessun anno scolastico.">
        Crea l’anno in «Anno scolastico»: le ore si contano per i suoi mesi.
      </Empty>
    );

  const rows = data?.report.rows ?? [];
  const people = [...new Map(rows.map((r) => [r.userId, r.displayName])).entries()];
  const shown = person === 'all' ? rows : rows.filter((r) => r.userId === person);
  const total = (pick: (r: ExtraHoursRow) => number) => shown.reduce((n, r) => n + pick(r), 0);
  const monthOptions = months.map((m) => [m, monthLabel(m)] as const);
  const csvPath = `/staff-extra-hours/csv?from=${from}&to=${to}${person === 'all' ? '' : `&userId=${person}`}`;

  return (
    <>
      <PageHead
        title="Ore eccedenti e attività aggiuntive"
        subtitle="Supplenze firmate e incontri di corsi e sportelli, per docente e per mese: il registro li somma da sé, gli atti annullati non contano."
        aside={
          data ? (
            <div className="actions">
              <div className="stats">
                <Stat label="Supplenze" value={total((r) => r.substitutions)} />
                <Stat label="Ore in tutto" value={hours(total((r) => r.totalMinutes))} />
              </div>
              <button
                type="button"
                className="btn line"
                disabled={shown.length === 0}
                onClick={() =>
                  void download(csvPath, `ore-eccedenti-${from}-${to}.csv`).catch(toast.error)
                }
              >
                <DownloadSimpleIcon size={18} aria-hidden="true" /> Esporta CSV
              </button>
            </div>
          ) : null
        }
      />
      <div className="cols">
        <div className="wide">
          <fieldset className="form-row" style={{ marginTop: 20, border: 0, padding: 0 }}>
            <legend className="sr-only">Periodo e persona</legend>
            <SelectField
              label="Dal mese"
              options={monthOptions}
              value={from}
              onChange={(m) => setRange({ from: m, to: m > to ? m : to })}
            />
            <SelectField
              label="Al mese"
              options={monthOptions}
              value={to}
              onChange={(m) => setRange({ from: m < from ? m : from, to: m })}
            />
            <SelectField
              label="Persona"
              options={[['all', 'Tutti i docenti'] as const, ...people]}
              value={person}
              onChange={setPerson}
            />
          </fieldset>
          {!data ? (
            <Loading />
          ) : shown.length === 0 ? (
            <Empty title="Nessuna ora eccedente nel periodo.">
              Qui arrivano le supplenze firmate dal supplente (non quelle a recupero di un permesso)
              e gli incontri registrati dei corsi che la scuola conta. Scegli altri mesi, o
              controlla la regola qui accanto.
            </Empty>
          ) : (
            <Block title="Per docente e per mese">
              <Scroll>
                <table className="table">
                  <caption className="sr-only">
                    Ore eccedenti da {monthLabel(from)} a {monthLabel(to)}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Docente</th>
                      <th scope="col">Mese</th>
                      <th scope="col" className="r">
                        Supplenze
                      </th>
                      <th scope="col" className="r">
                        Ore di supplenza
                      </th>
                      {SUPPORT_COURSE_KINDS.map((k) => (
                        <th key={k} scope="col" className="r">
                          {SUPPORT_KIND_LABELS[k]}
                        </th>
                      ))}
                      <th scope="col" className="r">
                        Totale
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((r) => (
                      <tr key={`${r.userId}-${r.month}`}>
                        <th scope="row">{r.displayName}</th>
                        <td>{monthLabel(r.month)}</td>
                        <td className="r num">{r.substitutions}</td>
                        <td className="r num">{hours(r.substitutionMinutes)}</td>
                        {SUPPORT_COURSE_KINDS.map((k) => (
                          <td key={k} className="r num">
                            {r.supportMinutes[k] ? hours(r.supportMinutes[k]) : '–'}
                          </td>
                        ))}
                        <td className="r num">
                          <strong>{hours(r.totalMinutes)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scroll>
            </Block>
          )}
        </div>
        <div>
          <Block
            title="Regola della scuola"
            hint="Cosa il registro conta come ore eccedenti; vale anche per i mesi già passati"
          >
            {!data ? (
              <Loading rows={3} />
            ) : (
              <form className="form" style={{ marginTop: 12 }} onSubmit={saveSettings}>
                <fieldset className="field" disabled={!can.presidenza}>
                  <legend>Incontri che contano</legend>
                  {SUPPORT_COURSE_KINDS.map((k) => (
                    <Checkbox
                      key={`${k}-${data.settings.supportKinds.join()}`}
                      name="supportKinds"
                      value={k}
                      defaultChecked={data.settings.supportKinds.includes(k)}
                      disabled={!can.presidenza}
                    >
                      {SUPPORT_KIND_LABELS[k]}
                    </Checkbox>
                  ))}
                </fieldset>
                <SelectField
                  key={data.settings.substitutionUnit}
                  label="Una supplenza firmata vale"
                  name="substitutionUnit"
                  options={UNIT_OPTIONS}
                  defaultValue={data.settings.substitutionUnit}
                  disabled={!can.presidenza}
                />
                {can.presidenza ? (
                  <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
                    <FloppyDiskIcon size={16} aria-hidden="true" /> Salva
                  </button>
                ) : (
                  <p className="label">La sceglie la presidenza.</p>
                )}
                <p className="label">
                  Le supplenze fatte per recuperare un permesso breve e le anticipazioni non sono
                  ore in più: non contano mai.
                </p>
              </form>
            )}
          </Block>
        </div>
      </div>
    </>
  );
}
