'use client';

import { CaretLeftIcon, CaretRightIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import {
  type ClockImportResult,
  ClockImportResultSchema,
  StaffAttendanceOverviewSchema,
  StaffBadgeSchema,
  StaffRestRequestSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, formatMinutes, monthLabel, previousMonth, todayIso } from '@/lib/format';
import { AttendanceSettingsBlock } from './attendance-settings-block';
import { PersonMonth } from './person-month';

function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/**
 * Presenze del personale (PERS-13): the month of everyone with a service timetable, the file of
 * the reader, the badges, the rest to grant, and the school's rules. Paper sheet, reader or both,
 * as the school chose.
 */
export default function StaffAttendancePage() {
  const { call, directory } = useSession();
  const toast = useToast();
  const [month, setMonth] = useState(() => todayIso().slice(0, 7));
  const [person, setPerson] = useState<string | null>(null);
  const [imported, setImported] = useState<ClockImportResult | null>(null);
  const [handingBack, setHandingBack] = useState<{ id: string; code: string } | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const { data, error, reload } = useLoad(
    async () => ({
      overview: await call(`/staff-attendance/months/${month}`, {
        schema: StaffAttendanceOverviewSchema,
      }),
      badges: await call('/staff-attendance/badges', { schema: z.array(StaffBadgeSchema) }),
      rest: await call('/staff-attendance/rest-requests/to-decide', {
        schema: z.array(StaffRestRequestSchema),
      }),
    }),
    [call, month],
  );

  async function write(path: string, body: unknown, done: string, form?: HTMLFormElement) {
    const ok = await toast.run(() => call(path, { method: 'POST', body }), done);
    if (ok) {
      form?.reset();
      void reload();
    }
    return ok;
  }

  async function importFile(form: HTMLFormElement) {
    const file = new FormData(form).get('file');
    if (!(file instanceof File) || file.size === 0) return;
    const content = await file.text();
    let result: ClockImportResult | null = null;
    const ok = await toast.run(async () => {
      result = await call('/staff-attendance/clock-ins/import', {
        method: 'POST',
        schema: ClockImportResultSchema,
        body: { format: 'csv', content },
      });
    }, 'File del rilevatore letto');
    if (ok) {
      setImported(result);
      form.reset();
      void reload();
    }
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const { overview, badges, rest } = data;
  const scheduled = new Set(overview.people.map((p) => p.userId));
  const others = (directory?.members ?? [])
    .filter((m) => m.role !== 'guardian' && m.role !== 'student' && !scheduled.has(m.userId))
    .filter((m, i, all) => all.findIndex((x) => x.userId === m.userId) === i)
    .sort((a, b) => a.displayName.localeCompare(b.displayName, 'it'));
  const activeBadges = badges.filter((b) => !b.cancellation);

  return (
    <>
      <PageHead
        title="Presenze del personale"
        subtitle="Orario di servizio, timbrature e foglio firme; ritardi e straordinari nella banca delle ore"
        aside={
          <fieldset className="actions">
            <legend className="sr-only">Mese</legend>
            <button
              type="button"
              className="btn line small"
              aria-label="Mese precedente"
              onClick={() => setMonth(previousMonth(month))}
            >
              <CaretLeftIcon aria-hidden="true" />
            </button>
            <strong style={{ minWidth: 130, textAlign: 'center' }}>{monthLabel(month)}</strong>
            <button
              type="button"
              className="btn line small"
              aria-label="Mese successivo"
              onClick={() => setMonth(nextMonth(month))}
            >
              <CaretRightIcon aria-hidden="true" />
            </button>
          </fieldset>
        }
      />

      <Block title="Il mese" hint={`${overview.people.length} con orario di servizio`}>
        {overview.people.length === 0 ? (
          <Empty title="Nessuno ha un orario di servizio in questo mese.">
            Scegli una persona qui sotto e definisci i suoi turni e rientri.
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Chi</th>
                  <th scope="col" className="r">
                    Dovute
                  </th>
                  <th scope="col" className="r">
                    Lavorate
                  </th>
                  <th scope="col" className="r">
                    Da recuperare
                  </th>
                  <th scope="col" className="r">
                    Straordinario
                  </th>
                  <th scope="col">Stato</th>
                  <th scope="col" className="r">
                    Azioni
                  </th>
                </tr>
              </thead>
              <tbody>
                {overview.people.map((p) => (
                  <tr key={p.userId}>
                    <th scope="row">{p.userName}</th>
                    <td className="r num">{formatMinutes(p.totals.expectedMinutes)}</td>
                    <td className="r num">{formatMinutes(p.totals.workedMinutes)}</td>
                    <td className="r num">{formatMinutes(p.totals.owedMinutes)}</td>
                    <td className="r num">{formatMinutes(p.totals.overtimeMinutes)}</td>
                    <td>
                      {p.closed ? (
                        <span className="tag green">Chiuso</span>
                      ) : p.totals.anomalies > 0 ? (
                        <span className="tag red">{p.totals.anomalies} da correggere</span>
                      ) : (
                        <span className="tag">Aperto</span>
                      )}
                    </td>
                    <td className="r">
                      <button
                        type="button"
                        className="btn small"
                        aria-pressed={person === p.userId}
                        onClick={() => setPerson(p.userId)}
                      >
                        Apri
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
        {others.length > 0 ? (
          <div className="form-row" style={{ marginTop: 12, alignItems: 'end' }}>
            <SelectField
              label="Un’altra persona del personale"
              value={null}
              onChange={(v) => setPerson(v)}
              options={others.map((m) => [m.userId, m.displayName] as const)}
            />
          </div>
        ) : null}
      </Block>

      {person ? (
        <PersonMonth key={`${person}-${month}`} userId={person} month={month} onChanged={reload} />
      ) : null}

      <div className="cols">
        <Block title="File del rilevatore" hint="Badge, data, ora, verso (E/U)">
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={(e) => {
              e.preventDefault();
              void importFile(e.currentTarget);
            }}
          >
            <label className="field">
              File CSV del rilevatore
              <input type="file" name="file" accept=".csv,.txt,text/csv,text/plain" required />
            </label>
            <p className="label">
              Ogni timbratura si prende una volta sola: ricaricare lo stesso file non la raddoppia.
              Le righe che non si leggono sono elencate, mai indovinate.
            </p>
            <button type="submit" className="btn small" style={{ width: 'fit-content' }}>
              <UploadSimpleIcon aria-hidden="true" /> Carica
            </button>
          </form>
        </Block>

        <Block title="Badge" hint={`${activeBadges.length} in uso`}>
          {activeBadges.length === 0 ? (
            <Empty title="Nessun badge assegnato.">
              Assegna a ogni persona il codice che il rilevatore scrive nel file.
            </Empty>
          ) : (
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Codice</th>
                    <th scope="col">Di chi</th>
                    <th scope="col" className="r">
                      Azioni
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activeBadges.map((b) => (
                    <tr key={b.id}>
                      <th scope="row" className="num">
                        {b.code}
                      </th>
                      <td>{b.userName}</td>
                      <td className="r">
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Restituisci il badge ${b.code}`}
                          onClick={() => setHandingBack({ id: b.id, code: b.code })}
                        >
                          Restituito
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
          {directory ? (
            <form
              className="form-row"
              style={{ marginTop: 12, alignItems: 'end' }}
              onSubmit={(e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const f = new FormData(form);
                void write(
                  '/staff-attendance/badges',
                  { userId: String(f.get('userId')), code: String(f.get('code')).trim() },
                  'Badge assegnato',
                  form,
                );
              }}
            >
              <SelectField
                label="Persona"
                name="userId"
                options={[
                  ...new Map(
                    directory.members
                      .filter((m) => m.role !== 'guardian' && m.role !== 'student')
                      .map((m) => [m.userId, m.displayName] as const),
                  ),
                ]}
              />
              <label className="field">
                Codice
                <input name="code" required pattern="[0-9A-Za-z\-]{1,32}" maxLength={32} />
              </label>
              <button type="submit" className="btn small">
                Assegna
              </button>
            </form>
          ) : null}
        </Block>
      </div>

      <Block title="Riposi compensativi da concedere" hint={`${rest.length}`}>
        {rest.length === 0 ? (
          <Empty title="Nessuna richiesta da decidere.">
            Il personale chiede il riposo dallo sportello, dal credito di straordinario.
          </Empty>
        ) : (
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Chi</th>
                  <th scope="col">Giorno</th>
                  <th scope="col" className="r">
                    Durata
                  </th>
                  <th scope="col" className="r">
                    Decisione
                  </th>
                </tr>
              </thead>
              <tbody>
                {rest.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      {r.applicantName}
                      {r.note ? <div className="label">{r.note}</div> : null}
                    </th>
                    <td className="num">{formatDate(r.date)}</td>
                    <td className="r num">{formatMinutes(r.minutes)}</td>
                    <td className="r" style={{ whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn small accent"
                        aria-label={`Concedi il riposo a ${r.applicantName} il ${formatDate(r.date)}`}
                        onClick={() =>
                          void write(
                            `/staff-attendance/rest-requests/${r.id}/decide`,
                            { status: 'approved' },
                            'Riposo concesso',
                          )
                        }
                      >
                        Concedi
                      </button>{' '}
                      <button
                        type="button"
                        className="btn small ghost"
                        aria-label={`Respingi il riposo di ${r.applicantName} il ${formatDate(r.date)}`}
                        onClick={() => setRejecting(r.id)}
                      >
                        Respingi
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
      </Block>

      <AttendanceSettingsBlock onChanged={reload} />

      {imported ? (
        <Dialog title="File del rilevatore letto" onClose={() => setImported(null)}>
          <p>
            {imported.imported} timbrature nuove, {imported.duplicates} già presenti.
          </p>
          {imported.errors.length > 0 ? (
            <>
              <p className="label">Righe non prese ({imported.errors.length}):</p>
              <ul>
                {imported.errors.map((e) => (
                  <li key={`${e.line}-${e.message}`}>
                    Riga {e.line}: {e.message}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </Dialog>
      ) : null}
      {handingBack ? (
        <CancelDialog
          title={`Badge ${handingBack.code} restituito`}
          confirm="Restituito"
          hint="Il codice si potrà dare a un’altra persona; le timbrature passate restano."
          onClose={() => setHandingBack(null)}
          onConfirm={async (reason) => {
            if (
              await write(
                `/staff-attendance/badges/${handingBack.id}/cancel`,
                { reason },
                'Badge restituito',
              )
            )
              setHandingBack(null);
          }}
        />
      ) : null}
      {rejecting ? (
        <CancelDialog
          title="Respingi il riposo compensativo"
          confirm="Respingi"
          label="Motivo (lo legge chi l’ha chiesto)"
          onClose={() => setRejecting(null)}
          onConfirm={async (reason) => {
            if (
              await write(
                `/staff-attendance/rest-requests/${rejecting}/decide`,
                { status: 'rejected', reason },
                'Riposo respinto',
              )
            )
              setRejecting(null);
          }}
        />
      ) : null}
    </>
  );
}
