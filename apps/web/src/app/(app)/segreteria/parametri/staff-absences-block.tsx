'use client';

import {
  STAFF_EMPLOYMENT_GROUPS,
  STAFF_REQUEST_KINDS,
  StaffAbsenceSettingsSchema,
} from '@registro/contracts';
import { Checkbox } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { EMPLOYMENT_GROUP_LABELS, STAFF_REQUEST_KIND_LABELS } from '@/lib/format';

/** The contract takes up to six paid slices per group; the CCNL reading needs three. */
const MAX_BANDS = 6;
/**
 * The band columns shown: at least three, one empty column after the longest group so a band can
 * be added (saved, it opens the next one), never fewer than what is saved, so a save of this form
 * never drops a band the school chose.
 */
function bandsOf(illness: Record<string, { payBands: readonly unknown[] }>): number[] {
  const longest = Math.max(0, ...Object.values(illness).map((r) => r.payBands.length));
  return Array.from({ length: Math.min(MAX_BANDS, Math.max(3, longest + 1)) }, (_, i) => i);
}
/**
 * An illness has its own rule: it is never one of the kinds withheld or reducing. A request of a
 * certificate (PERS-11) is no absence.
 */
const KINDS = STAFF_REQUEST_KINDS.filter((k) => k !== 'illness' && k !== 'certificate');
const LISTS = [
  ['withheldKinds', 'Giorni non retribuiti (trattenuta dell’intera giornata)'],
  ['holidayReducingKinds', 'Riducono in proporzione le ferie dell’anno'],
  ['seniorityReducingKinds', 'Non sono utili per l’anzianità di servizio'],
] as const;

/**
 * How the absences of the personnel count by kind of contract, and the decree (PERS-12): comporto
 * and pay of the illness, the first days withheld, the kinds not paid or reducing ferie and
 * seniority, the «VISTO…» of the decree. The register suggests its reading of the CCNL; the
 * presidenza changes it after hearing the DSGA.
 */
export function StaffAbsencesBlock() {
  const { call, can } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => call('/school/staff-absence-settings', { schema: StaffAbsenceSettingsSchema }),
    [call],
  );

  async function save(form: HTMLFormElement, bands: readonly number[]) {
    const f = new FormData(form);
    const n = (name: string) => Number(f.get(name));
    const illness = Object.fromEntries(
      STAFF_EMPLOYMENT_GROUPS.map((g) => [
        g,
        {
          windowMonths: n(`${g}.windowMonths`),
          protectedDays: n(`${g}.protectedDays`),
          payBands: bands
            .map((i) => ({
              days: n(`${g}.band${i}.days`),
              percent: n(`${g}.band${i}.percent`),
            }))
            .filter((b) => b.days > 0 && b.percent > 0),
        },
      ]),
    );
    const kinds = (name: string) => KINDS.filter((k) => f.getAll(name).includes(k));
    const body = {
      illness,
      illnessFirstDaysWithheld: n('illnessFirstDaysWithheld'),
      withheldKinds: kinds('withheldKinds'),
      holidayReducingKinds: kinds('holidayReducingKinds'),
      seniorityReducingKinds: kinds('seniorityReducingKinds'),
      unpaidIllnessReduces: f.get('unpaidIllnessReduces') === 'on',
      decreeOnApproval: f.get('decreeOnApproval') === 'on',
      decreePreamble: String(f.get('decreePreamble') ?? '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean),
    };
    const ok = await toast.run(
      () => call('/school/staff-absence-settings', { method: 'POST', body }),
      'Conteggi delle assenze salvati',
    );
    if (ok) void reload();
  }

  const edit = can.presidenza;
  const bands = data ? bandsOf(data.illness) : [];
  return (
    <Block
      title="Assenze del personale: conteggi e decreti"
      hint="Proposta del registro dal CCNL scuola, da verificare con il DSGA"
    >
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        <Loading rows={4} />
      ) : (
        <form
          key={JSON.stringify(data)}
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            void save(e.currentTarget, bands);
          }}
        >
          <fieldset className="field" disabled={!edit}>
            <legend className="label">
              Malattia: conservazione del posto (comporto) e retribuzione, in giorni di calendario
            </legend>
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Rapporto</th>
                    <th scope="col">Periodo (mesi)</th>
                    <th scope="col">Comporto (giorni)</th>
                    {bands.map((i) => (
                      <th scope="col" key={i}>
                        Fascia {i + 1}: giorni e %
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {STAFF_EMPLOYMENT_GROUPS.map((g) => {
                    const rule = data.illness[g];
                    const label = EMPLOYMENT_GROUP_LABELS[g] ?? g;
                    return (
                      <tr key={g}>
                        <th scope="row">{label}</th>
                        <td>
                          <input
                            type="number"
                            name={`${g}.windowMonths`}
                            aria-label={`${label}: periodo in mesi`}
                            min={1}
                            max={120}
                            required
                            defaultValue={rule.windowMonths}
                            style={{ width: 72 }}
                          />
                        </td>
                        <td>
                          <input
                            type="number"
                            name={`${g}.protectedDays`}
                            aria-label={`${label}: giorni di comporto`}
                            min={0}
                            max={3650}
                            required
                            defaultValue={rule.protectedDays}
                            style={{ width: 80 }}
                          />
                        </td>
                        {bands.map((i) => (
                          <td key={i} style={{ whiteSpace: 'nowrap' }}>
                            <input
                              type="number"
                              name={`${g}.band${i}.days`}
                              aria-label={`${label}, fascia ${i + 1}: giorni`}
                              min={0}
                              max={3650}
                              defaultValue={rule.payBands[i]?.days ?? ''}
                              style={{ width: 72 }}
                            />{' '}
                            <input
                              type="number"
                              name={`${g}.band${i}.percent`}
                              aria-label={`${label}, fascia ${i + 1}: percentuale della retribuzione`}
                              min={0}
                              max={100}
                              defaultValue={rule.payBands[i]?.percent ?? ''}
                              style={{ width: 64 }}
                            />
                            %
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Scroll>
            <p className="label">
              Il comporto si conta nel periodo che precede ogni giorno di malattia (36 mesi = il
              triennio). Dopo le fasce, i giorni restano senza retribuzione; una fascia vuota non
              conta. Fino a sei fasce: salvata una fascia nell’ultima colonna, se ne apre un’altra.
            </p>
          </fieldset>
          <label className="field">
            Primi giorni di ogni malattia con la trattenuta del D.L. 112/2008, art. 71
            <input
              type="number"
              name="illnessFirstDaysWithheld"
              min={0}
              max={60}
              required
              disabled={!edit}
              defaultValue={data.illnessFirstDaysWithheld}
            />
          </label>
          <Checkbox
            name="unpaidIllnessReduces"
            defaultChecked={data.unpaidIllnessReduces}
            disabled={!edit}
          >
            I giorni di malattia senza retribuzione riducono le ferie e l’anzianità
          </Checkbox>
          {LISTS.map(([name, legend]) => (
            <fieldset className="field" key={name} disabled={!edit}>
              <legend className="label">{legend}</legend>
              {KINDS.map((k) => (
                <Checkbox
                  key={k}
                  name={name}
                  value={k}
                  defaultChecked={(data[name] as readonly string[]).includes(k)}
                  disabled={!edit}
                >
                  {STAFF_REQUEST_KIND_LABELS[k] ?? k}
                </Checkbox>
              ))}
            </fieldset>
          ))}
          <Checkbox name="decreeOnApproval" defaultChecked={data.decreeOnApproval} disabled={!edit}>
            Emetti il decreto insieme all’accoglimento (altrimenti lo emette la segreteria)
          </Checkbox>
          <label className="field">
            Premesse del decreto, una per riga
            <textarea
              name="decreePreamble"
              rows={3}
              disabled={!edit}
              defaultValue={data.decreePreamble.join('\n')}
              aria-describedby="decree-preamble-hint"
            />
          </label>
          <p id="decree-preamble-hint" className="label">
            Vengono prima della norma del tipo di assenza, che il registro aggiunge da sé.
          </p>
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
