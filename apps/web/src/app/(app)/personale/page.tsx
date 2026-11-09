'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import {
  LeaveBalanceSchema,
  STAFF_REQUEST_KINDS,
  StaffLeaveSettingsSchema,
  type StaffRequest,
  StaffRequestSchema,
  SubmittedStaffRequestSchema,
} from '@registro/contracts';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { MyAppointments } from '@/components/appointments';
import { DateField, SelectField } from '@/components/fields';
import { printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { DecreeButton, StaffBalance } from '@/components/staff-balance';
import { StaffRequestFilesButton, StaffRequestFilesDialog } from '@/components/staff-request-files';
import { type StaffRequestFormData, StaffRequestFormSheet } from '@/components/staff-request-form';
import { periodOf, STATUS_TONE } from '@/components/staff-requests';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, PageHead, Scroll, Stat } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import {
  formatDate,
  formatInstant,
  STAFF_REQUEST_KIND_LABELS,
  STAFF_REQUEST_STATUS_LABELS,
  todayIso,
} from '@/lib/format';
import { MyAttendanceBlock } from './attendance-block';

/**
 * The personnel desk of each member of staff: ferie, permits, leaves, an illness notice, a strike.
 * Every request is protocolled when submitted; the principal (or the DSGA, for ATA) decides.
 */
export default function MyRequestsPage() {
  const { call, can, me, school } = useSession();
  const toast = useToast();
  const today = todayIso();
  const formRef = useRef<HTMLFormElement>(null);
  const [printing, setPrinting] = useState<StaffRequestFormData | null>(null);
  // Printed once the sheet is on the page; then the page is back as it was.
  useEffect(() => {
    if (printing) printSheet();
  }, [printing]);
  // Where the school takes the requests (HYB-9): in the register, on paper, or both.
  const { data: settings } = useLoad(
    () => call('/school/staff-leave-settings', { schema: StaffLeaveSettingsSchema }),
    [call],
  );
  const paperOnly = settings?.submissionChannel === 'paper';
  const [kind, setKind] = useState<(typeof STAFF_REQUEST_KINDS)[number]>('holiday');
  const [withdrawing, setWithdrawing] = useState<StaffRequest | null>(null);
  const [files, setFiles] = useState<StaffRequest | null>(null);
  const { data, error, reload } = useLoad(
    () => call('/staff-requests/mine', { schema: z.array(StaffRequestSchema) }),
    [call],
  );

  /** The paper form, filled in with what is in the form now and the balance of the person. */
  async function printForm() {
    const form = formRef.current;
    if (!form) return;
    const f = new FormData(form);
    const text = (k: string) => String(f.get(k) ?? '').trim() || null;
    const num = (k: string) => (text(k) ? Number(text(k)) : null);
    const startsOn = text('startsOn');
    const balance = await call(`/staff-requests/balance${startsOn ? `?date=${startsOn}` : ''}`, {
      schema: LeaveBalanceSchema,
    }).catch(() => null);
    setPrinting({
      applicantName: me.user.displayName,
      kind,
      startsOn,
      endsOn: text('endsOn') ?? startsOn,
      fromSlot: num('fromSlot'),
      toSlot: num('toSlot'),
      minutes: num('minutes'),
      reason: text('reason'),
      balance,
    });
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const mine = [...data].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
  const pending = mine.filter((r) => r.status === 'pending' && !r.cancellation).length;
  const silent = kind === 'illness' || kind === 'law_104_permit';
  const hourly = kind === 'short_permit';
  // A certificate or a declaration (PERS-11): the period it is about, no hours; the office issues it.
  const certificate = kind === 'certificate';

  return (
    <>
      <PageHead
        title="Sportello del personale"
        subtitle="Ferie, permessi, congedi, malattia e scioperi: ogni domanda è protocollata e decisa dal dirigente o dal DSGA"
        aside={
          <div className="actions">
            <Link className="btn line" href="/personale/fascicolo">
              Il mio fascicolo
            </Link>
            {can.teacher ? (
              <Link className="btn line" href="/personale/desiderata">
                Desiderata per l’orario
              </Link>
            ) : null}
            <div className="stats">
              <Stat label="In attesa" value={pending} tone={pending ? 'amber' : undefined} />
              <Stat label="Domande" value={mine.length} />
            </div>
          </div>
        }
      />
      <MyAppointments />
      <StaffBalance />
      <div className="cols">
        <Block title="Nuova domanda">
          {paperOnly ? (
            <p className="callout" style={{ marginTop: 12 }}>
              La scuola riceve le domande solo su carta: compila, stampa il modulo, firmalo e
              consegnalo in segreteria. Lo trovi poi qui fra le tue domande.
            </p>
          ) : null}
          <form
            ref={formRef}
            className="form"
            style={{ marginTop: 12 }}
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              const opt = (k: string) => {
                const v = String(f.get(k) ?? '').trim();
                return v ? { [k]: v } : {};
              };
              const num = (k: string) => {
                const v = String(f.get(k) ?? '');
                return v ? { [k]: Number(v) } : {};
              };
              const startsOn = String(f.get('startsOn'));
              let signature = '';
              const ok = await toast.run(async () => {
                signature = (
                  await call('/staff-requests', {
                    method: 'POST',
                    schema: SubmittedStaffRequestSchema,
                    body: {
                      kind,
                      startsOn,
                      endsOn: String(f.get('endsOn') || startsOn),
                      ...num('fromSlot'),
                      ...num('toSlot'),
                      ...num('minutes'),
                      ...(silent ? {} : opt('reason')),
                      ...(kind === 'illness' ? opt('certificateProtocol') : {}),
                    },
                  })
                ).protocolSignature;
              }, 'Domanda inviata');
              if (ok) {
                toast.ok(`Domanda inviata, protocollo ${signature}`);
                form.reset();
                void reload();
              }
            }}
          >
            <SelectField
              label="Che cosa chiedi"
              name="kind"
              value={kind}
              onChange={(v) => setKind(v as typeof kind)}
              options={STAFF_REQUEST_KINDS.map(
                (k) => [k, STAFF_REQUEST_KIND_LABELS[k] ?? k] as const,
              )}
            />
            {certificate ? (
              <p className="label">
                La segreteria del personale rilascia il certificato o la dichiarazione e te lo
                manda: lo trovi nel tuo fascicolo. Indica il periodo che deve riguardare.
              </p>
            ) : null}
            <div className="form-row">
              <DateField
                label={certificate ? 'Periodo dal' : 'Dal'}
                name="startsOn"
                defaultValue={today}
                required
              />
              <DateField label="Al (vuoto = un giorno)" name="endsOn" />
            </div>
            <div className="form-row" hidden={certificate}>
              <label className="field">
                Dalla ora {hourly ? '' : '(solo per un giorno)'}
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
            {silent ? (
              <p className="label">
                Per la malattia e i permessi della L. 104/1992 non si scrive il motivo: la scuola
                non deve conoscerlo.
              </p>
            ) : (
              <label className="field">
                {certificate
                  ? 'Che cosa ti serve e per quale uso (facoltativo)'
                  : 'Motivo (facoltativo)'}
                <input name="reason" maxLength={1000} />
              </label>
            )}
            <div className="actions">
              {paperOnly ? null : (
                <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
                  Invia la domanda
                </button>
              )}
              {settings && settings.submissionChannel !== 'register' ? (
                <button type="button" className="btn line" onClick={() => void printForm()}>
                  <PrinterIcon aria-hidden="true" /> Stampa il modulo
                </button>
              ) : null}
            </div>
          </form>
        </Block>
        <Block title="Le mie domande" className="wide" hint={`${mine.length}`}>
          {mine.length === 0 ? (
            <Empty title="Nessuna domanda.">
              Scrivi la prima domanda qui accanto: ricevi subito il numero di protocollo.
            </Empty>
          ) : (
            <Scroll>
              <table className="table">
                <thead>
                  <tr>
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
                  {mine.map((r) => (
                    <tr key={r.id} className={r.cancellation ? 'cancelled' : undefined}>
                      <th scope="row">
                        {STAFF_REQUEST_KIND_LABELS[r.kind]}
                        {r.reason ? <div className="label">{r.reason}</div> : null}
                      </th>
                      <td className="num">{periodOf(r)}</td>
                      <td className="num">
                        {r.protocolSignature}
                        <div className="label">
                          {r.channel === 'paper'
                            ? `su carta, consegnata il ${formatDate(r.submittedOn)}`
                            : formatInstant(r.submittedAt)}
                        </div>
                      </td>
                      <td>
                        {r.cancellation ? (
                          <span className="tag">Ritirata</span>
                        ) : (
                          <span className={`tag ${STATUS_TONE[r.status] ?? ''}`}>
                            {STAFF_REQUEST_STATUS_LABELS[r.status]}
                          </span>
                        )}
                        {r.decisionReason ? <div className="label">{r.decisionReason}</div> : null}
                        {r.decisionChannel === 'paper' && r.decidedOn ? (
                          <div className="label">decisa su carta il {formatDate(r.decidedOn)}</div>
                        ) : null}
                      </td>
                      <td className="r" style={{ whiteSpace: 'nowrap' }}>
                        <StaffRequestFilesButton request={r} onOpen={() => setFiles(r)} />{' '}
                        <DecreeButton request={r} />{' '}
                        {r.status === 'pending' && !r.cancellation ? (
                          <button
                            type="button"
                            className="btn small ghost"
                            aria-label={`Ritira la domanda ${r.protocolSignature}`}
                            onClick={() => setWithdrawing(r)}
                          >
                            Ritira
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Scroll>
          )}
        </Block>
      </div>
      <MyAttendanceBlock />
      {printing ? <StaffRequestFormSheet school={school.schoolName} form={printing} /> : null}
      {files ? (
        <StaffRequestFilesDialog
          request={files}
          mayAttach={files.status === 'pending' && !files.cancellation}
          onClose={() => setFiles(null)}
        />
      ) : null}
      {withdrawing ? (
        <CancelDialog
          title={`Ritira la domanda ${withdrawing.protocolSignature}`}
          hint="La domanda resta protocollata, segnata come ritirata."
          onClose={() => setWithdrawing(null)}
          onConfirm={async (reason) => {
            if (
              await toast.run(
                () =>
                  call(`/staff-requests/${withdrawing.id}/withdraw`, {
                    method: 'POST',
                    body: { reason },
                  }),
                'Domanda ritirata',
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
