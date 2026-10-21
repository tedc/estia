'use client';

import { BodySchema, DeliberationSchema, PlanDeadlinesSchema } from '@registro/contracts';
import { z } from 'zod';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { useCurrentYear } from '@/components/use-year';
import { formatDate } from '@/lib/format';

const DEADLINES = [
  ['peiInitial', 'PEI, approvazione iniziale'],
  ['peiInterim', 'PEI, verifica intermedia'],
  ['peiFinal', 'PEI, verifica finale'],
  ['pdpInitial', 'PDP, approvazione'],
  ['pfiInitial', 'PFI, approvazione'],
  ['pfiFinal', 'PFI, revisione finale'],
] as const;

/**
 * The parameters the presidenza decides: limits on assessments (with the deliberation of the
 * teachers' board), what guardians of an adult student see, the deadlines of PEI, PDP and PFI.
 * The calendar and the hours for messages have their own pages.
 */
export default function SchoolSettingsPage() {
  const { call, can } = useSession();
  const toast = useToast();
  const { year } = useCurrentYear();
  const { data, error, reload } = useLoad(async () => {
    const [deadlines, bodies] = await Promise.all([
      call('/school/plan-deadlines', { schema: PlanDeadlinesSchema }).catch(() => null),
      year
        ? call(`/bodies?schoolYearId=${year.id}`, { schema: z.array(BodySchema) })
        : Promise.resolve([]),
    ]);
    const boards = bodies.filter((b) => b.kind === 'teachers_board' && !b.cancellation);
    const deliberations = (
      await Promise.all(
        boards.map((b) =>
          call(`/bodies/${b.id}/deliberations`, { schema: z.array(DeliberationSchema) }).catch(
            () => [],
          ),
        ),
      )
    )
      .flat()
      .filter((d) => d.outcome === 'approved' && !d.cancellation);
    return { deadlines, deliberations };
  }, [call, year?.id]);

  async function post(path: string, body: unknown, done: string) {
    if (await toast.run(() => call(path, { method: 'POST', body }), done)) void reload();
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  return (
    <>
      <PageHead
        title="Parametri della scuola"
        subtitle="Le scelte della scuola che il registro applica: ognuna resta registrata con chi l’ha fatta"
      />
      {!can.presidenza ? (
        <p className="callout" style={{ marginTop: 16 }}>
          Li cambia la presidenza: qui puoi solo vederli.
        </p>
      ) : null}
      <p className="label" style={{ marginTop: 12 }}>
        Il registro non restituisce ancora i valori in vigore di verifiche e famiglie (WEBAPI-18): i
        moduli qui sotto li impostano di nuovo.
      </p>
      <div className="cols">
        <Block title="Verifiche">
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const week = String(f.get('maxPerWeek') ?? '');
              void post(
                '/school/assessment-limits',
                {
                  maxPerDay: Number(f.get('maxPerDay')),
                  maxPerWeek: week ? Number(week) : null,
                  deliberationId: String(f.get('deliberationId')),
                },
                'Limiti delle verifiche salvati',
              );
            }}
          >
            <div className="form-row">
              <label className="field">
                Verifiche scritte al giorno, al massimo
                <input type="number" name="maxPerDay" min={1} max={10} required defaultValue={1} />
              </label>
              <label className="field">
                Alla settimana (vuoto = senza limite)
                <input type="number" name="maxPerWeek" min={1} max={30} />
              </label>
            </div>
            <label className="field">
              Delibera del collegio che li stabilisce
              <select name="deliberationId" required>
                {data.deliberations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.reference}: {d.title}
                  </option>
                ))}
              </select>
            </label>
            {data.deliberations.length === 0 ? (
              <p className="label">
                Nessuna delibera approvata del collegio dei docenti: registrala prima in «Organi
                collegiali».
              </p>
            ) : null}
            <button
              type="submit"
              className="btn small"
              style={{ width: 'fit-content' }}
              disabled={!can.presidenza || data.deliberations.length === 0}
            >
              Salva
            </button>
          </form>
        </Block>
        <Block title="Studenti maggiorenni">
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void post(
                '/school/guardian-settings',
                {
                  adultGuardianAccess: String(f.get('adultGuardianAccess')),
                  adultGuardiansCanJustify: f.get('adultGuardiansCanJustify') === 'on',
                },
                'Regole per i maggiorenni salvate',
              );
            }}
          >
            <label className="field">
              Che cosa vedono i genitori di uno studente maggiorenne
              <select name="adultGuardianAccess" defaultValue="full">
                <option value="full">Tutto il registro</option>
                <option value="communications_only">Solo le comunicazioni</option>
                <option value="none">Niente</option>
              </select>
            </label>
            <label className="check">
              <input type="checkbox" name="adultGuardiansCanJustify" /> I genitori possono ancora
              giustificare
            </label>
            <button
              type="submit"
              className="btn small"
              style={{ width: 'fit-content' }}
              disabled={!can.presidenza}
            >
              Salva
            </button>
          </form>
        </Block>
        <Block title="Scadenze di PEI, PDP e PFI" hint="Giorno e mese, ogni anno">
          {data.deadlines ? (
            <form
              className="form"
              style={{ marginTop: 12 }}
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                const body = Object.fromEntries(
                  DEADLINES.map(([k]) => {
                    const v = String(f.get(k) ?? '');
                    return [k, v ? v.slice(5) : null];
                  }),
                );
                void post('/school/plan-deadlines', body, 'Scadenze salvate');
              }}
            >
              {DEADLINES.map(([k, label]) => (
                <label key={k} className="field">
                  {label} (ora il {formatDate(`2000-${data.deadlines?.[k]}`).slice(0, 5)})
                  <input
                    type="date"
                    name={k}
                    defaultValue={`${new Date().getFullYear()}-${data.deadlines?.[k]}`}
                  />
                </label>
              ))}
              <button
                type="submit"
                className="btn small"
                style={{ width: 'fit-content' }}
                disabled={!can.presidenza}
              >
                Salva le scadenze
              </button>
            </form>
          ) : (
            <p className="label" style={{ marginTop: 12 }}>
              Le scadenze le vedono la presidenza e il referente per l’inclusione.
            </p>
          )}
        </Block>
      </div>
    </>
  );
}
