'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import {
  CreatedResponseSchema,
  EarlyExitRequestSchema,
  FamilyActSettingsSchema,
  StandingPermissionRequestSchema,
} from '@registro/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { fileOf, uploadAttachment } from '@/components/attachments';
import { type FamilyForm, FamilyFormPage } from '@/components/family-forms';
import { Checkbox, DateField, SelectField, TimeField } from '@/components/fields';
import { PrintSheet, printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Dialog, ErrorNote, Loading } from '@/components/ui';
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

interface Guardian {
  userId: string;
  displayName: string;
  accessDenied: boolean;
}

type Paper = 'standing_permission' | 'early_exit';

/**
 * The requests of the family for one student (HYB-5): standing permissions and early exits asked
 * in the register or on the paper form. The office records a signed form with the guardian who
 * signed it and the date on it (scan optional); the presidenza grants or refuses.
 */
export function FamilyRequestsBlock({
  studentId,
  student,
  className,
  guardians,
}: {
  studentId: string;
  student: string;
  className: string | null;
  guardians: readonly Guardian[];
}) {
  const { call, can, school, personName } = useSession();
  const toast = useToast();
  const today = todayIso();
  const [recording, setRecording] = useState<Paper | null>(null);
  const [form, setForm] = useState<FamilyForm>('standing_permission');
  const [refusing, setRefusing] = useState<string | null>(null);
  const { data, error, reload } = useLoad(async () => {
    const [settings, permissions, exits] = await Promise.all([
      call('/school/family-act-settings', { schema: FamilyActSettingsSchema }),
      call(`/students/${studentId}/standing-permission-requests`, {
        schema: z.array(StandingPermissionRequestSchema),
      }),
      call(`/students/${studentId}/early-exit-requests`, {
        schema: z.array(EarlyExitRequestSchema),
      }),
    ]);
    return { settings, permissions, exits };
  }, [call, studentId]);
  const signers = guardians.filter((g) => !g.accessDenied);
  const who = (userId: string) =>
    guardians.find((g) => g.userId === userId)?.displayName ?? personName(userId);

  async function done(action: () => Promise<unknown>, message: string) {
    if (await toast.run(action, message)) {
      setRecording(null);
      setRefusing(null);
      void reload();
    }
  }

  function print(which: FamilyForm) {
    setForm(which);
    window.setTimeout(printSheet, 0);
  }

  const paper = (f: FormData) => ({
    signedBy: String(f.get('signedBy')),
    signedOn: String(f.get('signedOn')),
  });

  const signerFields = (
    <div className="form-row">
      <SelectField
        label="Chi ha firmato"
        name="signedBy"
        required
        options={signers.map((g) => ({ value: g.userId, label: g.displayName }))}
      />
      <DateField
        label="Data sul modulo"
        name="signedOn"
        required
        defaultValue={today}
        max={today}
      />
    </div>
  );

  return (
    <>
      <Block
        title="Permessi e uscite chiesti dalla famiglia"
        hint="Nel registro o con il modulo di carta, come sceglie la scuola"
        action={
          data && data.settings.standingPermission !== 'register' ? (
            <button
              type="button"
              className="btn small ghost"
              onClick={() => setRecording('standing_permission')}
            >
              Registra un modulo di permesso
            </button>
          ) : null
        }
      >
        {error ? <ErrorNote error={error} retry={reload} /> : null}
        {!data ? (
          <Loading rows={2} />
        ) : (
          <>
            {data.permissions.length === 0 && data.exits.length === 0 ? (
              <p className="empty">Nessuna richiesta della famiglia.</p>
            ) : (
              <ul className="plain todo-list">
                {data.permissions.map((r) => {
                  const state = REQUEST_STATE_LABELS[r.state] ?? { label: r.state, tone: 'ink' };
                  return (
                    <li key={r.id} className="todo">
                      <div className="what">
                        Permesso: {PERMISSION_LABELS[r.kind] ?? r.kind} alle {r.clockTime}{' '}
                        <span className={`tag ${state.tone}`}>{state.label}</span>
                        <small>
                          {r.weekdays.map((d) => WEEKDAYS_SHORT[d]).join(', ')}, dal{' '}
                          {formatDate(r.startsOn)} al {formatDate(r.endsOn)}. {r.reason}.{' '}
                          {requestWhereText(r)} da {who(r.requestedBy)}
                          {r.decision?.note ? `. ${r.decision.note}` : ''}
                        </small>
                      </div>
                      {r.state === 'pending' && can.presidenza ? (
                        <span>
                          <button
                            type="button"
                            className="btn small accent"
                            onClick={() =>
                              void done(
                                () =>
                                  call(`/standing-permission-requests/${r.id}/grant`, {
                                    method: 'POST',
                                    body: {},
                                  }),
                                'Permesso concesso',
                              )
                            }
                          >
                            Concedi
                          </button>{' '}
                          <button
                            type="button"
                            className="btn small ghost"
                            onClick={() => setRefusing(`/standing-permission-requests/${r.id}`)}
                          >
                            Rifiuta
                          </button>
                        </span>
                      ) : null}
                    </li>
                  );
                })}
                {data.exits.map((r) => {
                  const state = REQUEST_STATE_LABELS[r.state] ?? { label: r.state, tone: 'ink' };
                  return (
                    <li key={r.id} className="todo">
                      <div className="what">
                        Uscita del {formatDate(r.date)} alle {r.clockTime}{' '}
                        <span className={`tag ${state.tone}`}>{state.label}</span>
                        <small>
                          {requestWhereText(r)} da {who(r.requestedBy)}
                          {r.attendanceEventId ? '. Uscita registrata' : ''}
                          {r.decision?.note ? `. ${r.decision.note}` : ''}
                        </small>
                      </div>
                      {r.state === 'pending' && can.presidenza ? (
                        <span>
                          <button
                            type="button"
                            className="btn small accent"
                            onClick={() =>
                              void done(
                                () =>
                                  call(`/early-exit-requests/${r.id}/accept`, {
                                    method: 'POST',
                                    body: {},
                                  }),
                                'Uscita accolta',
                              )
                            }
                          >
                            Accogli
                          </button>{' '}
                          <button
                            type="button"
                            className="btn small ghost"
                            onClick={() => setRefusing(`/early-exit-requests/${r.id}`)}
                          >
                            Rifiuta
                          </button>
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="form-row" style={{ marginTop: 12 }}>
              {data.settings.earlyExit !== 'register' ? (
                <button
                  type="button"
                  className="btn small line"
                  onClick={() => setRecording('early_exit')}
                >
                  Registra un modulo di uscita
                </button>
              ) : null}
              {(['pickup_delegation', 'standing_permission', 'early_exit'] as const).map((f) => (
                <button key={f} type="button" className="btn small ghost" onClick={() => print(f)}>
                  <PrinterIcon aria-hidden />{' '}
                  {f === 'pickup_delegation'
                    ? 'Modulo di delega'
                    : f === 'standing_permission'
                      ? 'Modulo di permesso'
                      : 'Modulo di uscita'}
                </button>
              ))}
            </div>
          </>
        )}
      </Block>
      <PrintSheet>
        <FamilyFormPage
          form={form}
          school={school.schoolName}
          student={student}
          className={className}
        />
      </PrintSheet>
      {recording === 'standing_permission' ? (
        <Dialog title="Modulo di permesso permanente" onClose={() => setRecording(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const scan = fileOf(f);
              void done(async () => {
                const created = await call(`/students/${studentId}/standing-permission-requests`, {
                  method: 'POST',
                  body: {
                    kind: String(f.get('kind')),
                    weekdays: f.getAll('weekday').map(Number),
                    clockTime: String(f.get('clockTime')),
                    startsOn: String(f.get('startsOn')),
                    endsOn: String(f.get('endsOn')),
                    reason: String(f.get('reason')).trim(),
                    paper: paper(f),
                  },
                  schema: CreatedResponseSchema,
                });
                if (scan)
                  await uploadAttachment(call, 'standing_permission_request', created.id, scan);
              }, 'Modulo registrato');
            }}
          >
            {signerFields}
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
              <DateField label="Al" name="endsOn" required />
            </div>
            <label className="field">
              Motivo
              <input name="reason" required minLength={3} maxLength={500} />
            </label>
            <label className="field">
              Scansione del modulo firmato (facoltativa)
              <input type="file" name="file" />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra il modulo
            </button>
            <p className="label">Il permesso vale quando la presidenza lo concede.</p>
          </form>
        </Dialog>
      ) : null}
      {recording === 'early_exit' ? (
        <Dialog title="Modulo di uscita anticipata" onClose={() => setRecording(null)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const scan = fileOf(f);
              const note = String(f.get('note') ?? '').trim();
              void done(async () => {
                const created = await call(`/students/${studentId}/early-exit-requests`, {
                  method: 'POST',
                  body: {
                    date: String(f.get('date')),
                    clockTime: String(f.get('clockTime')),
                    ...(note ? { note } : {}),
                    paper: paper(f),
                  },
                  schema: CreatedResponseSchema,
                });
                if (scan) await uploadAttachment(call, 'early_exit_request', created.id, scan);
              }, 'Modulo registrato');
            }}
          >
            {signerFields}
            <div className="form-row">
              <DateField label="Giorno dell’uscita" name="date" required defaultValue={today} />
              <TimeField label="Ora" name="clockTime" required />
            </div>
            <label className="field">
              Motivo (facoltativo)
              <input name="note" maxLength={500} />
            </label>
            <label className="field">
              Scansione del modulo firmato (facoltativa)
              <input type="file" name="file" />
            </label>
            <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
              Registra il modulo
            </button>
          </form>
        </Dialog>
      ) : null}
      {refusing ? (
        <CancelDialog
          title="Rifiuta la richiesta"
          confirm="Rifiuta"
          onClose={() => setRefusing(null)}
          label="Motivo, che la famiglia legge"
          onConfirm={(reason) =>
            done(
              () => call(`${refusing}/refuse`, { method: 'POST', body: { reason } }),
              'Richiesta rifiutata',
            )
          }
        />
      ) : null}
    </>
  );
}
