'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import {
  LeaveBalanceSchema,
  STAFF_REQUEST_KINDS,
  StaffLeaveSettingsSchema,
  type StaffRequest,
  StaffRequestDecisionSchema,
  StaffRequestSchema,
  SubmittedStaffRequestSchema,
} from '@registro/contracts';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { StaffRequestFilesButton, StaffRequestFilesDialog } from '@/components/staff-request-files';
import { type StaffRequestFormData, StaffRequestFormSheet } from '@/components/staff-request-form';
import { periodOf, STATUS_TONE } from '@/components/staff-requests';
import { useToast } from '@/components/toast';
import { Block, Dialog, Empty, ErrorNote, Loading, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  formatDate,
  STAFF_REQUEST_KIND_LABELS,
  STAFF_REQUEST_STATUS_LABELS,
  todayIso,
} from '@/lib/format';

type Kind = (typeof STAFF_REQUEST_KINDS)[number];

// Who is not personnel of the school: they hand in no request.
const NOT_STAFF = new Set(['student', 'guardian', 'parent']);
// Who may sign a decision; the API checks the school's choice and the delegations of that day.
const DECIDERS = new Set(['principal', 'vice_principal', 'ds_collaborator', 'dsga']);

/**
 * Requests of the personnel handed in on paper (HYB-9): the office records the signed form for
 * the person, with the day it was handed in; it is protocolled and decided as the others, in the
 * register or on the form (then the office records who decided and the day). The scan of the
 * form is an optional attachment; a wrong record is cancelled with a reason while pending.
 */
export function PaperRequestsBlock() {
  const { call, directory, school } = useSession();
  const toast = useToast();
  const today = todayIso();
  const formRef = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<Kind>('holiday');
  const [applicantId, setApplicantId] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<StaffRequest | null>(null);
  const [cancelling, setCancelling] = useState<StaffRequest | null>(null);
  const [files, setFiles] = useState<StaffRequest | null>(null);
  const [printing, setPrinting] = useState<StaffRequestFormData | null>(null);
  useEffect(() => {
    if (printing) printSheet();
  }, [printing]);
  const { data, error, reload } = useLoad(
    async () => ({
      settings: await call('/school/staff-leave-settings', { schema: StaffLeaveSettingsSchema }),
      requests: await call('/staff-requests/paper', { schema: z.array(StaffRequestSchema) }),
    }),
    [call],
  );

  const members = [
    ...new Map(
      (directory?.members ?? [])
        .filter((m) => !NOT_STAFF.has(m.role))
        .map((m) => [m.userId, m.displayName] as const),
    ),
  ].sort((a, b) => a[1].localeCompare(b[1], 'it'));
  const deciders = [
    ...new Map(
      (directory?.members ?? [])
        .filter((m) => DECIDERS.has(m.role))
        .map((m) => [m.userId, m.displayName] as const),
    ),
  ];
  const nameOf = (id: string | null) => members.find(([u]) => u === id)?.[1] ?? '';

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading rows={3} />;
  const { settings, requests } = data;
  const takesPaper = settings.submissionChannel !== 'register';
  const decidesOnPaper = settings.decisionChannel !== 'register';
  if (!takesPaper && requests.length === 0) return null;
  const silent = kind === 'illness' || kind === 'law_104_permit';
  const hourly = kind === 'short_permit';

  function fields(form: HTMLFormElement) {
    const f = new FormData(form);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const num = (k: string) => (text(k) ? { [k]: Number(text(k)) } : {});
    const opt = (k: string) => (text(k) ? { [k]: text(k) } : {});
    const startsOn = text('startsOn');
    return {
      kind,
      startsOn,
      endsOn: text('endsOn') || startsOn,
      ...num('fromSlot'),
      ...num('toSlot'),
      ...num('minutes'),
      ...(silent ? {} : opt('reason')),
      ...(kind === 'illness' ? opt('certificateProtocol') : {}),
      submittedOn: text('submittedOn') || today,
    };
  }

  async function printForm() {
    const form = formRef.current;
    if (!form) return;
    const v = fields(form) as Record<string, unknown> & { startsOn: string; endsOn: string };
    const balance = applicantId
      ? await call(
          `/staff-requests/balance?userId=${applicantId}${v.startsOn ? `&date=${v.startsOn}` : ''}`,
          { schema: LeaveBalanceSchema },
        ).catch(() => null)
      : null;
    setPrinting({
      applicantName: nameOf(applicantId),
      kind,
      startsOn: v.startsOn || null,
      endsOn: v.endsOn || null,
      fromSlot: (v.fromSlot as number | undefined) ?? null,
      toSlot: (v.toSlot as number | undefined) ?? null,
      minutes: (v.minutes as number | undefined) ?? null,
      reason: (v.reason as string | undefined) ?? null,
      balance,
    });
  }

  return (
    <Block
      title="Domande consegnate su carta"
      hint="La segreteria registra il modulo firmato con la data di consegna"
    >
      {takesPaper ? (
        <form
          ref={formRef}
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            if (!applicantId) {
              toast.error('Scegli chi ha consegnato il modulo.');
              return;
            }
            let signature = '';
            const ok = await toast.run(async () => {
              signature = (
                await call('/staff-requests/paper', {
                  method: 'POST',
                  schema: SubmittedStaffRequestSchema,
                  body: { ...fields(form), applicantId },
                })
              ).protocolSignature;
            }, 'Domanda registrata');
            if (ok) {
              toast.ok(`Domanda registrata, protocollo ${signature}`);
              form.reset();
              void reload();
            }
          }}
        >
          <div className="form-row">
            <SelectField
              label="Chi l’ha consegnata"
              value={applicantId}
              onChange={setApplicantId}
              options={members.map(([value, label]) => ({ value, label }))}
            />
            <SelectField
              label="Che cosa chiede"
              value={kind}
              onChange={(v) => setKind(v as Kind)}
              options={STAFF_REQUEST_KINDS.map(
                (k) => [k, STAFF_REQUEST_KIND_LABELS[k] ?? k] as const,
              )}
            />
            <DateField label="Consegnata il" name="submittedOn" defaultValue={today} required />
          </div>
          <div className="form-row">
            <DateField label="Dal" name="startsOn" defaultValue={today} required />
            <DateField label="Al (vuoto = un giorno)" name="endsOn" />
            <label className="field">
              Dalla ora
              <input type="number" name="fromSlot" min={1} max={12} required={hourly} />
            </label>
            <label className="field">
              Alla ora
              <input type="number" name="toSlot" min={1} max={12} />
            </label>
            {hourly ? (
              <label className="field">
                Minuti da recuperare
                <input type="number" name="minutes" min={1} max={600} required />
              </label>
            ) : null}
          </div>
          {kind === 'illness' ? (
            <label className="field">
              Numero del certificato telematico (facoltativo)
              <input name="certificateProtocol" maxLength={40} />
            </label>
          ) : null}
          {silent ? null : (
            <label className="field">
              Motivo scritto sul modulo (facoltativo)
              <input name="reason" maxLength={1000} />
            </label>
          )}
          <div className="actions">
            <button type="submit" className="btn accent">
              Registra la domanda
            </button>
            <button type="button" className="btn line" onClick={() => void printForm()}>
              <PrinterIcon aria-hidden="true" /> Stampa il modulo
            </button>
          </div>
        </form>
      ) : (
        <p className="label" style={{ marginTop: 12 }}>
          La scuola riceve le domande solo nel registro: qui restano quelle registrate da carta.
        </p>
      )}
      {decidesOnPaper ? (
        <p className="label" style={{ marginTop: 12 }}>
          {settings.decisionChannel === 'paper'
            ? 'La scuola decide sul modulo firmato: qui ci sono anche le domande presentate nel registro in attesa, per registrare chi ha deciso e quando.'
            : 'Qui ci sono anche le domande presentate nel registro in attesa: se la decisione è firmata su carta, registrala da qui.'}
        </p>
      ) : null}
      {requests.length === 0 ? (
        <Empty title="Nessuna domanda registrata da carta.">
          Quando qualcuno consegna il modulo firmato, registralo qui sopra: riceve il protocollo e
          la vede fra le sue domande.
        </Empty>
      ) : (
        <Scroll>
          <table className="table" style={{ marginTop: 12 }}>
            <thead>
              <tr>
                <th scope="col">Chi</th>
                <th scope="col">Domanda</th>
                <th scope="col">Quando</th>
                <th scope="col">Protocollo</th>
                <th scope="col">Stato</th>
                <th scope="col" className="r">
                  Azioni
                </th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => {
                const open = r.status === 'pending' && !r.cancellation;
                const onPaper = r.channel === 'paper';
                return (
                  <tr key={r.id} className={r.cancellation ? 'cancelled' : undefined}>
                    <th scope="row">{r.applicantName}</th>
                    <td>{STAFF_REQUEST_KIND_LABELS[r.kind]}</td>
                    <td className="num">{periodOf(r)}</td>
                    <td className="num">
                      {r.protocolSignature}
                      <div className="label">
                        {onPaper ? 'consegnata' : 'presentata nel registro'} il{' '}
                        {formatDate(r.submittedOn)}
                      </div>
                    </td>
                    <td>
                      {r.cancellation ? (
                        <span className="tag">Annullata</span>
                      ) : (
                        <span className={`tag ${STATUS_TONE[r.status] ?? ''}`}>
                          {STAFF_REQUEST_STATUS_LABELS[r.status]}
                        </span>
                      )}
                      {r.decisionChannel === 'paper' && r.decidedOn ? (
                        <div className="label">decisa su carta il {formatDate(r.decidedOn)}</div>
                      ) : null}
                    </td>
                    <td className="r" style={{ whiteSpace: 'nowrap' }}>
                      <StaffRequestFilesButton request={r} onOpen={() => setFiles(r)} />{' '}
                      {open && decidesOnPaper ? (
                        <button
                          type="button"
                          className="btn small line"
                          aria-label={`Registra la decisione su carta della domanda ${r.protocolSignature}`}
                          onClick={() => setDeciding(r)}
                        >
                          Decisione su carta
                        </button>
                      ) : null}{' '}
                      {open && onPaper ? (
                        <button
                          type="button"
                          className="btn small ghost"
                          aria-label={`Annulla la domanda ${r.protocolSignature}`}
                          onClick={() => setCancelling(r)}
                        >
                          Annulla
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Scroll>
      )}
      {printing ? <StaffRequestFormSheet school={school.schoolName} form={printing} /> : null}
      {files ? (
        <StaffRequestFilesDialog
          request={files}
          mayAttach={!files.cancellation && files.channel === 'paper'}
          onClose={() => setFiles(null)}
        />
      ) : null}
      {cancelling ? (
        <CancelDialog
          title={`Annulla la domanda ${cancelling.protocolSignature}`}
          hint="La domanda resta protocollata, segnata come annullata con il motivo."
          onClose={() => setCancelling(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/staff-requests/${cancelling.id}/cancel-paper`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Domanda annullata',
              )
            ) {
              setCancelling(null);
              void reload();
            }
          }}
        />
      ) : null}
      {deciding ? (
        <PaperDecisionDialog
          request={deciding}
          deciders={deciders}
          onClose={() => setDeciding(null)}
          onDone={() => {
            setDeciding(null);
            void reload();
          }}
        />
      ) : null}
    </Block>
  );
}

/** The decision written on the form: the outcome, who signed it and the day written on it. */
function PaperDecisionDialog({
  request,
  deciders,
  onClose,
  onDone,
}: {
  request: StaffRequest;
  deciders: readonly (readonly [string, string])[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [status, setStatus] = useState<'approved' | 'rejected'>('approved');
  const [deciderId, setDeciderId] = useState<string | null>(null);
  return (
    <Dialog title={`Decisione su carta: ${request.applicantName}`} onClose={onClose}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!deciderId) {
            toast.error('Scegli chi ha firmato la decisione.');
            return;
          }
          const f = new FormData(e.currentTarget);
          const reason = String(f.get('reason') ?? '').trim();
          const ok = await toast.run(
            () =>
              call(`/staff-requests/${request.id}/paper-decision`, {
                method: 'POST',
                schema: StaffRequestDecisionSchema,
                body: {
                  status,
                  deciderId,
                  decidedOn: String(f.get('decidedOn')),
                  ...(reason ? { reason } : {}),
                },
              }),
            'Decisione registrata',
          );
          if (ok) onDone();
        }}
      >
        <SelectField
          label="Esito scritto sul modulo"
          value={status}
          onChange={(v) => setStatus(v as typeof status)}
          options={[
            ['approved', 'Accolta'],
            ['rejected', 'Respinta'],
          ]}
        />
        <SelectField
          label="Chi ha firmato"
          value={deciderId}
          onChange={setDeciderId}
          options={deciders.map(([value, label]) => ({ value, label }))}
        />
        <DateField
          label="Data della decisione"
          name="decidedOn"
          defaultValue={todayIso()}
          required
        />
        <label className="field">
          Motivo{' '}
          {status === 'rejected'
            ? '(obbligatorio, lo legge chi ha fatto la domanda)'
            : '(facoltativo)'}
          <input name="reason" minLength={2} maxLength={1000} required={status === 'rejected'} />
        </label>
        <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
          Registra la decisione
        </button>
      </form>
    </Dialog>
  );
}
