'use client';

import { PeriodSchema, SchoolYearSchema } from '@registro/contracts';
import { type FormEvent } from 'react';
import { z } from 'zod';
import { Rollover } from '@/components/rollover';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, PageHead } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, todayIso } from '@/lib/format';

const KINDS = {
  term: 'Trimestre',
  semester: 'Quadrimestre',
  pentamester: 'Pentamestre',
  other: 'Altro',
};

/** School years and their periods: the frame of averages and scrutinies. */
export default function SchoolYearPage() {
  const { call } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(async () => {
    const years = await call('/school-years', { schema: z.array(SchoolYearSchema) });
    const periods = await Promise.all(
      years.map(async (y) => ({
        yearId: y.id,
        list: await call(`/school-years/${y.id}/periods`, { schema: z.array(PeriodSchema) }),
      })),
    );
    return { years, periods };
  }, [call]);

  async function submit(
    e: FormEvent<HTMLFormElement>,
    path: string,
    body: (f: FormData) => unknown,
  ) {
    e.preventDefault();
    const form = e.currentTarget;
    const ok = await toast.run(
      () => call(path, { method: 'POST', body: body(new FormData(form)) }),
      'Salvato',
    );
    if (ok) {
      form.reset();
      void reload();
    }
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const today = todayIso();
  const current =
    data.years.find((y) => y.startsOn <= today && today <= y.endsOn) ??
    [...data.years].sort((a, b) => b.startsOn.localeCompare(a.startsOn))[0];
  return (
    <>
      <PageHead
        title="Anno e periodi"
        subtitle="Le date decidono medie, scrutini e validità dell’anno."
      />
      <div className="cols">
        <div className="wide">
          {data.years.length === 0 ? <Empty title="Nessun anno scolastico." /> : null}
          {data.years.map((y) => {
            const periods = data.periods.find((p) => p.yearId === y.id)?.list ?? [];
            return (
              <Block
                key={y.id}
                title={`Anno ${y.label}`}
                hint={`Dal ${formatDate(y.startsOn)} al ${formatDate(y.endsOn)}`}
              >
                {periods.length === 0 ? (
                  <p className="empty">
                    Nessun periodo: aggiungi trimestre e pentamestre (o due quadrimestri).
                  </p>
                ) : (
                  <ul className="plain todo-list">
                    {periods.map((p) => (
                      <li key={p.id} className="todo">
                        <div className="what">
                          {p.name}
                          <small>
                            {formatDate(p.startsOn)} – {formatDate(p.endsOn)}
                          </small>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                <form
                  className="form-row"
                  style={{ marginTop: 12 }}
                  onSubmit={(e) =>
                    void submit(e, `/school-years/${y.id}/periods`, (f) => ({
                      kind: f.get('kind'),
                      ordinal: periods.length + 1,
                      name: String(f.get('name')).trim(),
                      startsOn: f.get('startsOn'),
                      endsOn: f.get('endsOn'),
                    }))
                  }
                >
                  <label className="field">
                    Tipo
                    <select name="kind">
                      {Object.entries(KINDS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    Nome
                    <input name="name" required placeholder="Primo trimestre" />
                  </label>
                  <label className="field">
                    Dal
                    <input name="startsOn" type="date" required />
                  </label>
                  <label className="field">
                    Al
                    <input name="endsOn" type="date" required />
                  </label>
                  <button type="submit" className="btn">
                    Aggiungi periodo
                  </button>
                </form>
              </Block>
            );
          })}
        </div>
        <Block title="Nuovo anno scolastico">
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={(e) =>
              void submit(e, '/school-years', (f) => ({
                label: String(f.get('label')).trim(),
                startsOn: f.get('startsOn'),
                endsOn: f.get('endsOn'),
              }))
            }
          >
            <label className="field">
              Anno
              <input name="label" required pattern="\d{4}/\d{2}" placeholder="2027/28" />
            </label>
            <div className="form-row">
              <label className="field">
                Dal
                <input name="startsOn" type="date" required />
              </label>
              <label className="field">
                Al
                <input name="endsOn" type="date" required />
              </label>
            </div>
            <button type="submit" className="btn" style={{ width: 'fit-content' }}>
              Crea l’anno
            </button>
          </form>
        </Block>
      </div>
      {current ? <Rollover year={current} onDone={() => void reload()} /> : null}
    </>
  );
}
