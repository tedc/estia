'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import {
  EarlyExitRequestSchema,
  FamilyActSettingsSchema,
  StandingPermissionRequestSchema,
  StandingPermissionSchema,
} from '@registro/contracts';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { z } from 'zod';
import { type FamilyForm, FamilyFormPage } from '@/components/family-forms';
import { Checkbox, DateField, SelectField, TimeField } from '@/components/fields';
import { PrintSheet, printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  formatDate,
  PERMISSION_LABELS,
  REQUEST_STATE_LABELS,
  requestWhereText,
  todayIso,
  WEEKDAYS,
  WEEKDAYS_SHORT,
} from '@/lib/format';

type Request = { id: string; state: string; where: string; signedOn: string | null } & {
  decision: { note: string | null } | null;
};

function StateTag({ request }: { request: Request }) {
  const state = REQUEST_STATE_LABELS[request.state] ?? { label: request.state, tone: 'ink' };
  return <span className={`tag ${state.tone}`}>{state.label}</span>;
}

/**
 * The early exits of a day and the standing permissions (for the school bus), asked by the
 * family (HYB-5): in the register with SPID or CIE, or on the paper form printed here, as the
 * school chooses. The school accepts or refuses; the family reads the answer here.
 */
export default function FamilyPermissionsPage() {
  const { sid } = useParams<{ sid: string }>();
  const { call, myStudents, school } = useSession();
  const toast = useToast();
  const today = todayIso();
  const student = myStudents.find((s) => s.id === sid);
  const [form, setForm] = useState<FamilyForm>('early_exit');
  const [withdrawing, setWithdrawing] = useState<string | null>(null);
  const { data, error, reload } = useLoad(async () => {
    const [settings, exits, asked, permissions] = await Promise.all([
      call(`/students/${sid}/family-act-settings`, { schema: FamilyActSettingsSchema }),
      call(`/students/${sid}/early-exit-requests`, { schema: z.array(EarlyExitRequestSchema) }),
      call(`/students/${sid}/standing-permission-requests`, {
        schema: z.array(StandingPermissionRequestSchema),
      }),
      call(`/students/${sid}/standing-permissions`, { schema: z.array(StandingPermissionSchema) }),
    ]);
    return { settings, exits, asked, permissions };
  }, [call, sid]);
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const exitInRegister = data.settings.earlyExit !== 'paper';
  const exitOnPaper = data.settings.earlyExit !== 'register';
  const permissionInRegister = data.settings.standingPermission !== 'paper';
  const permissionOnPaper = data.settings.standingPermission !== 'register';
  const granted = data.permissions.filter((p) => !p.cancellation && p.endsOn >= today);

  function print(which: FamilyForm) {
    setForm(which);
    // The sheet is drawn with the chosen form before the dialog of the browser opens.
    window.setTimeout(printSheet, 0);
  }

  const withdraw = (r: Request, path: string) =>
    r.state === 'pending' ? (
      <button
        type="button"
        className="btn small ghost"
        onClick={() => setWithdrawing(`${path}/${r.id}/cancel`)}
      >
        Ritira
      </button>
    ) : null;

  return (
    <>
      <h1 className="title">Permessi e uscite</h1>
      <p className="subtitle">
        Chiedi un’uscita anticipata o un permesso permanente: la scuola risponde qui.
      </p>

      <Block title="Uscita anticipata" hint="Per un giorno: lo studente esce prima della fine">
        {data.exits.length === 0 ? (
          <Empty title="Nessuna richiesta.">
            {exitInRegister
              ? 'Chiedila qui sotto.'
              : 'Stampa il modulo, firmalo e fallo consegnare a scuola.'}
          </Empty>
        ) : (
          <ul className="plain todo-list">
            {data.exits.map((r) => (
              <li key={r.id} className="todo">
                <div className="what">
                  {formatDate(r.date)} alle {r.clockTime} <StateTag request={r} />
                  <small>
                    {requestWhereText(r)}
                    {r.decision?.note ? `. ${r.decision.note}` : ''}
                    {r.attendanceEventId ? '. Uscita registrata' : ''}
                  </small>
                </div>
                {withdraw(r, '/early-exit-requests')}
              </li>
            ))}
          </ul>
        )}
        {exitInRegister ? (
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={async (e) => {
              e.preventDefault();
              const el = e.currentTarget;
              const f = new FormData(el);
              const note = String(f.get('note') ?? '').trim();
              const ok = await toast.run(
                () =>
                  call(`/students/${sid}/early-exit-requests`, {
                    method: 'POST',
                    body: {
                      date: String(f.get('date')),
                      clockTime: String(f.get('clockTime')),
                      ...(note ? { note } : {}),
                    },
                  }),
                'Richiesta inviata',
              );
              if (ok) {
                el.reset();
                void reload();
              }
            }}
          >
            <div className="form-row">
              <DateField label="Giorno" name="date" required defaultValue={today} min={today} />
              <TimeField label="Ora dell’uscita" name="clockTime" required />
            </div>
            <label className="field">
              Motivo (facoltativo)
              <input name="note" maxLength={500} />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Chiedi l’uscita
            </button>
          </form>
        ) : null}
        {exitOnPaper ? (
          <button
            type="button"
            className="btn line small"
            style={{ marginTop: 12 }}
            onClick={() => print('early_exit')}
          >
            <PrinterIcon aria-hidden /> Stampa il modulo di uscita
          </button>
        ) : null}
      </Block>

      <Block
        title="Permesso permanente"
        hint="Un’ora fissa in alcuni giorni, per esempio il trasporto"
      >
        {granted.length > 0 ? (
          <ul className="plain todo-list">
            {granted.map((p) => (
              <li key={p.id} className="todo">
                <div className="what">
                  {PERMISSION_LABELS[p.kind] ?? p.kind} alle {p.clockTime}{' '}
                  <span className="tag green">Concesso</span>
                  <small>
                    {p.weekdays.map((d) => WEEKDAYS_SHORT[d]).join(', ')}, dal{' '}
                    {formatDate(p.startsOn)} al {formatDate(p.endsOn)}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
        {data.asked.length === 0 && granted.length === 0 ? (
          <Empty title="Nessun permesso.">
            {permissionInRegister
              ? 'Chiedilo qui sotto.'
              : 'Stampa il modulo, firmalo e consegnalo in segreteria.'}
          </Empty>
        ) : (
          <ul className="plain todo-list">
            {data.asked.map((r) => (
              <li key={r.id} className="todo">
                <div className="what">
                  {PERMISSION_LABELS[r.kind] ?? r.kind} alle {r.clockTime} <StateTag request={r} />
                  <small>
                    {r.weekdays.map((d) => WEEKDAYS_SHORT[d]).join(', ')}, dal{' '}
                    {formatDate(r.startsOn)} al {formatDate(r.endsOn)}. {requestWhereText(r)}
                    {r.decision?.note ? `. ${r.decision.note}` : ''}
                  </small>
                </div>
                {withdraw(r, '/standing-permission-requests')}
              </li>
            ))}
          </ul>
        )}
        {permissionInRegister ? (
          <form
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={async (e) => {
              e.preventDefault();
              const el = e.currentTarget;
              const f = new FormData(el);
              const ok = await toast.run(
                () =>
                  call(`/students/${sid}/standing-permission-requests`, {
                    method: 'POST',
                    body: {
                      kind: String(f.get('kind')),
                      weekdays: f.getAll('weekday').map(Number),
                      clockTime: String(f.get('clockTime')),
                      startsOn: String(f.get('startsOn')),
                      endsOn: String(f.get('endsOn')),
                      reason: String(f.get('reason')).trim(),
                    },
                  }),
                'Richiesta inviata',
              );
              if (ok) {
                el.reset();
                void reload();
              }
            }}
          >
            <div className="form-row">
              <SelectField
                label="Che cosa"
                name="kind"
                required
                defaultValue="early_exit"
                options={[
                  { value: 'early_exit', label: 'Uscita anticipata' },
                  { value: 'late_entry', label: 'Entrata posticipata' },
                ]}
              />
              <TimeField label="Ora" name="clockTime" required />
            </div>
            <fieldset className="field">
              <legend>Giorni della settimana</legend>
              <div className="form-row">
                {[1, 2, 3, 4, 5, 6].map((d) => (
                  <Checkbox key={d} name="weekday" value={String(d)}>
                    {WEEKDAYS[d]}
                  </Checkbox>
                ))}
              </div>
            </fieldset>
            <div className="form-row">
              <DateField label="Dal" name="startsOn" required defaultValue={today} />
              <DateField label="Al" name="endsOn" required min={today} />
            </div>
            <label className="field">
              Motivo
              <input name="reason" required minLength={3} maxLength={500} />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Chiedi il permesso
            </button>
            <p className="label">Il permesso vale quando la presidenza lo concede.</p>
          </form>
        ) : null}
        {permissionOnPaper ? (
          <button
            type="button"
            className="btn line small"
            style={{ marginTop: 12 }}
            onClick={() => print('standing_permission')}
          >
            <PrinterIcon aria-hidden /> Stampa il modulo del permesso
          </button>
        ) : null}
      </Block>

      <PrintSheet>
        <FamilyFormPage
          form={form}
          school={school.schoolName}
          student={student ? `${student.givenName} ${student.familyName}` : ''}
          className={student?.className ?? null}
        />
      </PrintSheet>
      {withdrawing ? (
        <CancelDialog
          title="Ritira la richiesta"
          confirm="Ritira"
          onClose={() => setWithdrawing(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () => call(withdrawing, { method: 'POST', body: { reason } }),
                'Richiesta ritirata',
              )
            ) {
              setWithdrawing(null);
              void reload();
            }
          }}
        />
      ) : null}
    </>
  );
}
