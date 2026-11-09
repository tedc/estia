'use client';

import { PrinterIcon, SealCheckIcon, SignatureIcon } from '@phosphor-icons/react';
import {
  type DisciplinaryMeasure,
  type DisciplineAcknowledgements,
  StudentGuardiansSchema,
} from '@registro/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { fileOf, uploadAttachment } from '@/components/attachments';
import { DateField, SelectField } from '@/components/fields';
import { printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Dialog } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { formatDate, formatInstant, MEASURE_KIND_LABELS, todayIso } from '@/lib/format';
import { MeasureLetter } from './measure-letter';

type Acks = DisciplineAcknowledgements;
type MeasureAck = Acks['measures'][number];
type NoteAck = Acks['notes'][number];

const VIA_LABELS: Record<string, string> = {
  register: 'nel registro',
  paper: 'su carta, in segreteria',
  pec: 'via PEC',
};

const created = (r: unknown) => (r as { id: string }).id;

/**
 * Where the family's notice of a measure stands (HYB-8), and what the office does on paper: print
 * the letter with its receipt, record «consegnato e firmato», record an appeal that came on paper
 * or by PEC with the day it was presented. Each record is cancelled with a reason.
 */
export function MeasureNotice({
  measure,
  ack,
  channels,
  studentName,
  className,
  onChanged,
}: {
  measure: DisciplinaryMeasure;
  ack: MeasureAck | undefined;
  channels: Acks['channels'];
  studentName: string;
  className: string | null;
  onChanged: () => void;
}) {
  const { can, school, personName } = useSession();
  const [dialog, setDialog] = useState<'delivery' | 'appeal' | 'cancel' | null>(null);
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    if (!printing) return;
    window.addEventListener('afterprint', () => setPrinting(false), { once: true });
    printSheet();
  }, [printing]);
  if (!ack) return null;
  const { progress, delivery, appeal } = ack;
  const what = `${MEASURE_KIND_LABELS[measure.kind]} del ${formatDate(measure.decidedOn)}`;
  const office = can.office && !measure.cancellation;
  const paperNotice = channels.measureNotice !== 'register';
  const paperAppeal = channels.appeal !== 'register';

  return (
    <>
      <p className="label" style={{ marginTop: 4 }}>
        {progress.where === 'register' && progress.at ? (
          <span className="tag green">
            Presa visione nel registro il {formatInstant(progress.at)}
            {ack.views[0] ? `, ${personName(ack.views[0].userId)}` : ''}
          </span>
        ) : progress.where === 'paper' && delivery ? (
          <span className="tag green">
            Consegnato e firmato il {formatDate(delivery.deliveredOn)} da {delivery.signerName}
          </span>
        ) : measure.cancellation ? null : (
          <span className="tag amber">La famiglia non ne ha ancora preso visione</span>
        )}
        {delivery && progress.where !== 'paper' ? (
          <> Ricevuta firmata il {formatDate(delivery.deliveredOn)}.</>
        ) : null}
        {appeal ? (
          <>
            {' '}
            Ricorso del {formatDate(appeal.filedOn)}, {VIA_LABELS[appeal.via] ?? appeal.via}
            {appeal.decided ? ', deciso' : ', da decidere'}.
          </>
        ) : null}
      </p>
      {office && (paperNotice || paperAppeal) ? (
        <div className="actions" style={{ marginTop: 6 }}>
          {paperNotice ? (
            <button
              type="button"
              className="btn small ghost"
              aria-label={`Stampa la lettera: ${what}`}
              onClick={() => setPrinting(true)}
            >
              <PrinterIcon aria-hidden="true" /> Stampa la lettera
            </button>
          ) : null}
          {paperNotice && !delivery ? (
            <button
              type="button"
              className="btn small ghost"
              aria-label={`Consegnato e firmato: ${what}`}
              onClick={() => setDialog('delivery')}
            >
              <SignatureIcon aria-hidden="true" /> Consegnato e firmato
            </button>
          ) : null}
          {delivery ? (
            <button
              type="button"
              className="btn small ghost"
              aria-label={`Annulla la consegna: ${what}`}
              onClick={() => setDialog('cancel')}
            >
              Annulla la consegna
            </button>
          ) : null}
          {paperAppeal && !appeal ? (
            <button
              type="button"
              className="btn small ghost"
              aria-label={`Ricorso su carta o PEC: ${what}`}
              onClick={() => setDialog('appeal')}
            >
              Ricorso su carta o PEC
            </button>
          ) : null}
        </div>
      ) : null}

      {printing ? (
        <MeasureLetter
          school={school.schoolName}
          measure={measure}
          appeal={channels.appeal}
          studentName={studentName}
          className={className}
          seenAt={progress.where === 'register' ? progress.at : null}
        />
      ) : null}

      {dialog === 'delivery' ? (
        <DeliveryDialog
          measure={measure}
          what={what}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            onChanged();
          }}
        />
      ) : null}
      {dialog === 'appeal' ? (
        <PaperAppealDialog
          measureId={measure.id}
          what={what}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            onChanged();
          }}
        />
      ) : null}
      {dialog === 'cancel' ? (
        <CancelRecord
          title="Annulla la consegna registrata"
          path={`/disciplinary-measures/${measure.id}/delivery/cancel`}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            onChanged();
          }}
        />
      ) : null}
    </>
  );
}

function DeliveryDialog({
  measure,
  what,
  onClose,
  onSaved,
}: {
  measure: DisciplinaryMeasure;
  what: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const { data } = useLoad(
    () =>
      call(`/students/${measure.studentId}/guardians`, { schema: StudentGuardiansSchema }).catch(
        () => null,
      ),
    [call, measure.studentId],
  );
  const guardians = (data?.guardians ?? []).filter((g) => !g.accessDenied);
  const [signer, setSigner] = useState<string>('');
  const chosen = signer || guardians[0]?.userId || 'other';

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get('signerName') ?? '').trim();
    const body = {
      deliveredOn: String(f.get('deliveredOn')),
      ...(chosen === 'other' ? { signerName: name } : { guardianUserId: chosen }),
    };
    const file = fileOf(f);
    const ok = await toast.run(async () => {
      const id = created(
        await call(`/disciplinary-measures/${measure.id}/delivery`, { method: 'POST', body }),
      );
      if (file) await uploadAttachment(call, 'disciplinary_measure_delivery', id, file);
    }, 'Consegna registrata');
    if (ok) onSaved();
  }

  return (
    <Dialog title={`Consegnato e firmato: ${what}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <SelectField
          label="Chi ha firmato la ricevuta"
          value={chosen}
          onChange={setSigner}
          options={[
            ...guardians.map((g) => [g.userId, g.displayName] as const),
            ['other', 'Un’altra persona (scrivi il nome)'] as const,
          ]}
        />
        {chosen === 'other' ? (
          <label className="field">
            Nome di chi ha firmato
            <input name="signerName" required minLength={3} maxLength={200} />
          </label>
        ) : null}
        <DateField label="Consegnato il" name="deliveredOn" defaultValue={todayIso()} required />
        <label className="field">
          Ricevuta firmata, scansionata (facoltativa)
          <input type="file" name="file" accept="application/pdf,image/*" />
        </label>
        <div className="actions">
          <button type="submit" className="btn accent">
            <SealCheckIcon aria-hidden="true" /> Registra la consegna
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function PaperAppealDialog({
  measureId,
  what,
  onClose,
  onSaved,
}: {
  measureId: string;
  what: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? '').trim();
    const file = fileOf(f);
    const ok = await toast.run(async () => {
      const id = created(
        await call(`/disciplinary-measures/${measureId}/paper-appeals`, {
          method: 'POST',
          body: {
            filedOn: s('filedOn'),
            via: s('via'),
            signerName: s('signerName'),
            grounds: s('grounds'),
          },
        }),
      );
      if (file) await uploadAttachment(call, 'disciplinary_appeal', id, file);
    }, 'Ricorso registrato');
    if (ok) onSaved();
  }

  return (
    <Dialog title={`Ricorso su carta o PEC: ${what}`} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <div className="form-row">
          <DateField
            label="Presentato il"
            hint="Conta per il termine del ricorso"
            name="filedOn"
            defaultValue={todayIso()}
            required
          />
          <SelectField
            label="Arrivato"
            name="via"
            defaultValue="paper"
            options={[
              ['paper', 'Su carta, in segreteria'],
              ['pec', 'Via PEC'],
            ]}
          />
        </div>
        <label className="field">
          Firmato da
          <input name="signerName" required minLength={3} maxLength={200} />
        </label>
        <label className="field">
          Motivi (o un riassunto del ricorso allegato)
          <textarea name="grounds" required minLength={3} maxLength={4000} />
        </label>
        <label className="field">
          Ricorso scansionato o PEC (facoltativo)
          <input type="file" name="file" accept="application/pdf,image/*,message/rfc822" />
        </label>
        <div className="actions">
          <button type="submit" className="btn accent">
            Registra il ricorso
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/**
 * The «visto» of a note for one student (HYB-8): given in the register by the family, or signed
 * on the diary and marked here by a teacher of the class.
 */
export function NoteVisto({
  ack,
  studentId,
  onChanged,
}: {
  ack: NoteAck | undefined;
  studentId: string;
  onChanged: () => void;
}) {
  const { call, can, personName } = useSession();
  const toast = useToast();
  const [cancelling, setCancelling] = useState(false);
  if (!ack || (!ack.asked && !ack.progress.where)) return null;
  const mark = can.teacher || can.office;

  return (
    <div className="label" style={{ marginTop: 4 }}>
      {ack.progress.where === 'register' && ack.progress.at ? (
        <span className="tag green">
          Visto nel registro il {formatInstant(ack.progress.at)}
          {ack.views[0] ? `, ${personName(ack.views[0].userId)}` : ''}
        </span>
      ) : ack.progress.where === 'paper' ? (
        <span className="tag green">Visto firmato sul diario</span>
      ) : (
        <span className="tag amber">Manca il visto della famiglia</span>
      )}
      {mark && ack.progress.signOnPaper ? (
        <button
          type="button"
          className="btn small ghost"
          style={{ marginLeft: 8 }}
          onClick={async () => {
            if (
              await toast.run(
                () =>
                  call(`/notes/${ack.noteId}/paper-acknowledgement`, {
                    method: 'POST',
                    body: { studentId },
                  }),
                'Visto sul diario segnato',
              )
            )
              onChanged();
          }}
        >
          <SignatureIcon aria-hidden="true" /> Visto sul diario
        </button>
      ) : null}
      {mark && ack.paper ? (
        <button
          type="button"
          className="btn small ghost"
          style={{ marginLeft: 8 }}
          onClick={() => setCancelling(true)}
        >
          Annulla il visto
        </button>
      ) : null}
      {cancelling ? (
        <CancelRecord
          title="Annulla il visto sul diario"
          path={`/notes/${ack.noteId}/paper-acknowledgement/cancel`}
          extra={{ studentId }}
          onClose={() => setCancelling(false)}
          onDone={() => {
            setCancelling(false);
            onChanged();
          }}
        />
      ) : null}
    </div>
  );
}

function CancelRecord({
  title,
  path,
  extra,
  onClose,
  onDone,
}: {
  title: string;
  path: string;
  extra?: Record<string, string>;
  onClose: () => void;
  onDone: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  return (
    <CancelDialog
      title={title}
      confirm="Annulla la registrazione"
      onClose={onClose}
      onConfirm={async (reason) => {
        if (
          await toast.run(
            () => call(path, { method: 'POST', body: { ...extra, reason } }),
            'Registrazione annullata',
          )
        )
          onDone();
      }}
    />
  );
}
