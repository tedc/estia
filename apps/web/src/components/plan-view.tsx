'use client';

import { PrinterIcon } from '@phosphor-icons/react';
import {
  type PlanSigner,
  PlanTemplatesSchema,
  SchoolYearSchema,
  type StudentPlan,
  StudentPlanSchema,
  StudentPlanVersionSchema,
} from '@registro/contracts';
import { focusWhenReady } from '@registro/ui/focus';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { DateField, SelectField } from '@/components/fields';
import { PrintPage, PrintSheet, printSheet } from '@/components/print-sheet';
import { CancelDialog } from '@/components/register/hours-table';
import { formatDate, formatInstant, MEASURE_LABELS, PLAN_LABELS, todayIso } from '@/lib/format';
import {
  CHANNEL_TEXT,
  type PlanSignatureStatus,
  signedText,
  signerName,
  signerText,
} from './plan-signers';
import { useSession } from './session';
import { useToast } from './toast';
import { Block, Dialog, Empty, ErrorNote, Loading } from './ui';
import { useLoad } from './use-load';

type Kind = 'pei' | 'pdp' | 'pfi' | 'pfp';

const STAGE_LABELS: Record<string, string> = {
  initial: 'Approvazione iniziale',
  interim_review: 'Verifica intermedia',
  final_review: 'Verifica finale',
};

type Status = PlanSignatureStatus;

/**
 * Who signs the version and where (HYB-6): signed in the register, on paper, not yet. Who keeps
 * special-category data records a signed sheet and cancels a mistaken signature with a reason.
 */
function PlanSigners({
  status,
  office,
  onPaper,
  onCancel,
}: {
  status: Status;
  office: boolean;
  onPaper: (signer: PlanSigner) => void;
  onCancel: (signer: PlanSigner) => void;
}) {
  if (status.signers.length === 0)
    return (
      <p className="empty" style={{ marginTop: 10 }}>
        Nessun genitore registrato: aggiungilo nella scheda dello studente.
      </p>
    );
  return (
    <table className="table" style={{ marginTop: 10 }}>
      <caption className="sr-only">Firme della versione</caption>
      <thead>
        <tr>
          <th scope="col">Chi firma</th>
          <th scope="col">Stato</th>
          {office ? (
            <th scope="col">
              <span className="sr-only">Azioni</span>
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {status.signers.map((x) => (
          <tr key={x.key}>
            <td>
              {signerName(x)}
              {x.expected ? null : <span className="label"> — non è più tra i firmatari</span>}
            </td>
            <td>
              <span className={`tag ${x.where ? 'green' : 'amber'}`}>{signerText(x)}</span>
              {x.paper ? (
                <span className="label" style={{ display: 'block' }}>
                  Registrata da {x.paper.recordedByName} il {formatInstant(x.paper.recordedAt)}
                </span>
              ) : null}
            </td>
            {office ? (
              <td>
                <div className="actions">
                  {x.signOnPaper && x.expected ? (
                    <button type="button" className="btn small line" onClick={() => onPaper(x)}>
                      Firmato su carta<span className="sr-only">: {signerName(x)}</span>
                    </button>
                  ) : null}
                  {x.paper || x.registerSignatureId ? (
                    <button type="button" className="btn small ghost" onClick={() => onCancel(x)}>
                      Annulla la firma<span className="sr-only"> di {signerName(x)}</span>
                    </button>
                  ) : null}
                </div>
              </td>
            ) : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Where a version is: written, approved, taken by the family; with the action that is due. */
function PlanFlow({
  plan,
  canWrite,
  mySignature,
  myKey,
  family,
  onApprove,
  onSign,
}: {
  plan: StudentPlan;
  canWrite: boolean;
  mySignature: StudentPlan['signatures'][number] | null;
  /** My key among the signers: my user id, or `student` for the student. */
  myKey: string;
  family: boolean;
  onApprove: () => void;
  onSign: (kind: 'acknowledged' | 'signed') => void;
}) {
  const a = plan.approval;
  const status = plan.signatureStatus;
  const signed = status ? status.signed : plan.signatures.length > 0;
  // The register asks me when the school takes it and I have not signed, here or on paper.
  const askMe = status
    ? (status.signers.find((x) => x.key === myKey)?.askInRegister ?? false)
    : !mySignature;
  return (
    <div className="card" style={{ marginTop: 12, padding: 14 }}>
      <ol className="steps" style={{ marginTop: 0 }}>
        <li className="done">
          <span className="n" aria-hidden="true">
            ✓
          </span>
          <div>
            Versione {plan.version} scritta<span className="sr-only">: fatto</span>
            <small>
              {plan.authorName}, {formatInstant(plan.createdAt)}
            </small>
          </div>
        </li>
        <li className={a ? 'done' : 'cur'}>
          <span className="n" aria-hidden="true">
            {a ? '✓' : '2'}
          </span>
          <div>
            {a ? `${STAGE_LABELS[a.stage]} il ${formatDate(a.decidedOn)}` : 'Approvazione'}
            <span className="sr-only">{a ? ': fatto' : ': da fare'}</span>
            <small>
              {a
                ? `Registrata da ${a.approvedByName}${plan.inForce ? '. È la versione in vigore' : ''}`
                : plan.kind === 'pei'
                  ? 'Del GLO'
                  : 'Del consiglio di classe'}
            </small>
            {a && a.presentMembers.length > 0 ? (
              <small>
                Presenti:{' '}
                {a.presentMembers
                  .map((p) =>
                    p.qualification ? `${p.displayName} (${p.qualification})` : p.displayName,
                  )
                  .join(', ')}
              </small>
            ) : null}
            {!a && canWrite ? (
              <button
                type="button"
                className="btn small line"
                style={{ marginTop: 6 }}
                onClick={onApprove}
              >
                Registra l’approvazione
              </button>
            ) : null}
          </div>
        </li>
        <li className={signed ? 'done' : a ? 'cur' : ''}>
          <span className="n" aria-hidden="true">
            {signed ? '✓' : '3'}
          </span>
          <div>
            Firma della famiglia o dello studente
            <span className="sr-only">{signed ? ': fatto' : ': da fare'}</span>
            <small>
              {!a
                ? 'Dopo l’approvazione'
                : status
                  ? `${CHANNEL_TEXT[status.channel] ?? ''} ${signedText(status)}`
                  : plan.signatures.length
                    ? plan.signatures
                        .map(
                          (x) =>
                            `${x.displayName}${x.role === 'self' ? ' (studente)' : ''}: ${x.kind === 'signed' ? 'firmato' : 'presa visione'} il ${formatInstant(x.signedAt)}`,
                        )
                        .join('; ')
                    : 'In attesa della firma o della presa visione'}
            </small>
            {family && a && askMe ? (
              <div className="actions" style={{ marginTop: 6 }}>
                <button type="button" className="btn small accent" onClick={() => onSign('signed')}>
                  Firmo
                </button>
                <button
                  type="button"
                  className="btn small line"
                  onClick={() => onSign('acknowledged')}
                >
                  Prendo visione
                </button>
              </div>
            ) : null}
            {family && a && status?.channel === 'paper' && !mySignature ? (
              <p className="label" style={{ marginTop: 6 }}>
                La scuola raccoglie la firma su carta: la trovi al GLO o in segreteria.
              </p>
            ) : null}
          </div>
        </li>
      </ol>
    </div>
  );
}

type Measure = { kind: 'compensatory' | 'dispensatory'; text: string; subjectId: string | null };

/**
 * PEI, PDP or PFI of one student, in versions, with approval and the family's signature. Every read is recorded by the API, which also decides
 * who may read (class teachers, guardians) and who may write a new version.
 */
export function PlanView({
  studentId,
  kinds = ['pei', 'pdp'],
}: {
  studentId: string;
  /** Which plans this page shows: PEI and PDP, the PFI, or the PFP. */
  kinds?: Kind[];
}) {
  const { call, subjectName, directory, me, can, school } = useSession();
  const toast = useToast();
  const [chosen, setChosen] = useState<string | null>(null);
  const [paperFor, setPaperFor] = useState<PlanSigner | null>(null);
  const [cancelFor, setCancelFor] = useState<PlanSigner | null>(null);
  const [editing, setEditing] = useState<Kind | null>(null);
  const [approving, setApproving] = useState(false);
  const { data, error, reload } = useLoad(async () => {
    const [all, templates] = await Promise.all([
      call(`/students/${studentId}/plans`, { schema: z.array(StudentPlanVersionSchema) }),
      call('/student-plan-templates', { schema: PlanTemplatesSchema }),
    ]);
    const versions = all.filter((v) => kinds.includes(v.kind));
    const id = chosen ?? versions[versions.length - 1]?.id ?? null;
    const plan = id ? await call(`/student-plans/${id}`, { schema: StudentPlanSchema }) : null;
    return { versions, plan, templates };
  }, [call, studentId, chosen, kinds.join()]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading text="Apro il documento riservato…" />;
  const { plan, versions } = data;
  const canWrite = plan ? plan.access === 'write' : Boolean(directory);
  // Who keeps special-category data records paper signatures and cancels mistaken ones (HYB-6).
  const office = can.has('students.special');

  /** The editor replaces the page: closing it brings focus back to the button that opened it. */
  const closeEditor = () => {
    const was = editing;
    setEditing(null);
    focusWhenReady(() =>
      document.querySelector<HTMLButtonElement>(`button[data-new-plan="${was}"]`),
    );
  };
  if (editing)
    return (
      <PlanEditor
        kind={editing}
        studentId={studentId}
        base={plan?.kind === editing ? plan : null}
        onClose={closeEditor}
        onSaved={() => {
          closeEditor();
          setChosen(null);
          void reload();
        }}
      />
    );

  return (
    <>
      <div className="actions" style={{ marginTop: 16, justifyContent: 'space-between' }}>
        {/* The version on screen is pressed: said, not only drawn (WCAG 1.3.1, 4.1.2). */}
        <fieldset className="actions" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <legend className="sr-only">Versione del piano</legend>
          {versions.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`btn small ${v.id === plan?.id ? '' : 'line'}`}
              aria-pressed={v.id === plan?.id}
              onClick={() => setChosen(v.id)}
            >
              {PLAN_LABELS[v.kind]} v{v.version}
            </button>
          ))}
        </fieldset>
        {canWrite ? (
          <div className="actions">
            {[...kinds].reverse().map((k) => (
              <button
                key={k}
                type="button"
                className="btn small line"
                data-new-plan={k}
                onClick={() => setEditing(k)}
              >
                Nuova versione del {PLAN_LABELS[k]}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      {plan ? (
        <PlanFlow
          plan={plan}
          canWrite={canWrite}
          mySignature={plan.signatures.find((x) => x.userId === me.user.id) ?? null}
          myKey={plan.access === 'read' && can.student ? 'student' : me.user.id}
          family={can.family && !can.staff}
          onApprove={() => setApproving(true)}
          onSign={async (kind) => {
            if (
              await toast.run(
                () => call(`/student-plans/${plan.id}/sign`, { method: 'POST', body: { kind } }),
                kind === 'signed' ? 'Firma registrata' : 'Presa visione registrata',
              )
            )
              void reload();
          }}
        />
      ) : null}
      {plan?.signatureStatus ? (
        <Block
          title="Firme"
          hint={CHANNEL_TEXT[plan.signatureStatus.channel]}
          action={
            <button type="button" className="btn small ghost" onClick={printSheet}>
              <PrinterIcon aria-hidden="true" /> Stampa per la firma
            </button>
          }
        >
          <PlanSigners
            status={plan.signatureStatus}
            office={office}
            onPaper={setPaperFor}
            onCancel={setCancelFor}
          />
        </Block>
      ) : null}
      {plan?.signatureStatus && plan.approval ? (
        <PrintSheet>
          <PrintPage
            school={school.schoolName}
            title={`${PLAN_LABELS[plan.kind]}, versione ${plan.version}`}
            date={plan.approval.decidedOn}
            subtitle={`${STAGE_LABELS[plan.approval.stage]}: versione approvata`}
            columns={['Chi firma']}
            signature={plan.signatureStatus.channel !== 'register'}
            rows={plan.signatureStatus.signers
              .filter((x) => x.expected)
              .map((x) => ({
                key: x.key,
                cells: [signerName(x)],
                signed: x.where ? signerText(x) : null,
              }))}
            empty="Nessun genitore registrato per lo studente."
          >
            {Object.entries(plan.sections).map(([key, sec]) => (
              <section key={key}>
                <h3>{titleOf(key)}</h3>
                <p style={{ whiteSpace: 'pre-wrap' }}>{sec.text || '—'}</p>
              </section>
            ))}
            {plan.measures.length ? (
              <>
                <h3>Misure</h3>
                <ul>
                  {plan.measures.map((m, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: measures have no ids.
                    <li key={i}>
                      {m.text} ({MEASURE_LABELS[m.kind]?.toLowerCase()},{' '}
                      {m.subjectId ? subjectName(m.subjectId) : 'tutte le materie'})
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </PrintPage>
        </PrintSheet>
      ) : null}
      {paperFor && plan ? (
        <Dialog
          title={`Firmato su carta: ${signerName(paperFor)}`}
          onClose={() => setPaperFor(null)}
        >
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const body = {
                signerRole: paperFor.role,
                ...(paperFor.role === 'guardian' ? { signerUserId: paperFor.key } : {}),
                kind: String(f.get('kind')),
                signedOn: String(f.get('signedOn')),
              };
              if (
                await toast.run(
                  () =>
                    call(`/student-plans/${plan.id}/paper-signatures`, { method: 'POST', body }),
                  'Firma su carta registrata',
                )
              ) {
                setPaperFor(null);
                void reload();
              }
            }}
          >
            <p className="label">
              Registra il foglio firmato al GLO o in segreteria. La scansione si può allegare al
              documento, se serve.
            </p>
            <div className="form-row">
              <SelectField
                label="Che cosa"
                name="kind"
                options={[
                  ['signed', 'Firma'],
                  ['acknowledged', 'Presa visione'],
                ]}
              />
              <DateField
                label="Data scritta sul foglio"
                name="signedOn"
                defaultValue={todayIso()}
                max={todayIso()}
                required
              />
            </div>
            <div className="actions">
              <button type="submit" className="btn accent">
                Registra
              </button>
              <button type="button" className="btn ghost" onClick={() => setPaperFor(null)}>
                Annulla
              </button>
            </div>
          </form>
        </Dialog>
      ) : null}
      {cancelFor ? (
        <CancelDialog
          title={`Annulla la firma di ${signerName(cancelFor)}`}
          hint="La firma resta nel registro, annullata, con il motivo, chi e quando."
          confirm="Annulla la firma"
          onClose={() => setCancelFor(null)}
          onConfirm={async (reason) => {
            const path = cancelFor.paper
              ? `/student-plan-paper-signatures/${cancelFor.paper.id}/cancel`
              : `/student-plan-signatures/${cancelFor.registerSignatureId}/cancel`;
            if (
              await toast.run(
                () => call(path, { method: 'POST', body: { reason } }),
                'Firma annullata',
              )
            ) {
              setCancelFor(null);
              void reload();
            }
          }}
        />
      ) : null}
      {approving && plan ? (
        <form
          className="form card"
          style={{ padding: 14, marginTop: 12, maxWidth: 560 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              await toast.run(
                () =>
                  call(`/student-plans/${plan.id}/approve`, {
                    method: 'POST',
                    body: { stage: String(f.get('stage')), decidedOn: String(f.get('decidedOn')) },
                  }),
                'Approvazione registrata: è la versione in vigore',
              )
            ) {
              setApproving(false);
              void reload();
            }
          }}
        >
          <p className="label">
            {plan.kind === 'pei'
              ? 'Il PEI lo approva il GLO.'
              : 'Lo approva il consiglio di classe, con la delibera a verbale.'}
          </p>
          <div className="form-row">
            <SelectField label="Momento" name="stage" options={Object.entries(STAGE_LABELS)} />
            <DateField
              label="Approvata il"
              name="decidedOn"
              defaultValue={todayIso()}
              max={todayIso()}
              required
            />
          </div>
          <div className="actions">
            <button type="submit" className="btn accent">
              Registra l’approvazione
            </button>
            <button type="button" className="btn ghost" onClick={() => setApproving(false)}>
              Annulla
            </button>
          </div>
        </form>
      ) : null}
      {!plan ? (
        <Empty title={`Nessun ${kinds.map((k) => PLAN_LABELS[k]).join(' o ')}.`}>
          {canWrite
            ? 'Scrivi la prima versione con i pulsanti qui sopra.'
            : 'La scuola non ne ha redatti.'}
        </Empty>
      ) : (
        <div className="cols">
          <article className="wide">
            <p className="label" style={{ marginTop: 16 }}>
              {PLAN_LABELS[plan.kind]}, versione {plan.version}, di {plan.authorName},{' '}
              {formatInstant(plan.createdAt)}.
              {plan.access === 'read' ? ' Puoi leggerlo, non modificarlo.' : ''}
            </p>
            {Object.entries(plan.sections).map(([key, s]) => (
              <Block key={key} title={titleOf(key)}>
                <p style={{ whiteSpace: 'pre-wrap', marginTop: 10, maxWidth: '72ch' }}>
                  {s.text || '—'}
                </p>
              </Block>
            ))}
          </article>
          {plan.kind === 'pfi' || plan.kind === 'pfp' ? null : (
            <Block title="Misure">
              {plan.measures.length === 0 ? (
                <p className="empty">Nessuna misura.</p>
              ) : (
                <ul className="plain stack tight" style={{ marginTop: 10 }}>
                  {plan.measures.map((m, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: measures have no ids.
                    <li key={i} className={`note${m.kind === 'dispensatory' ? ' accent' : ''}`}>
                      {m.text}
                      <span className="label" style={{ display: 'block' }}>
                        {MEASURE_LABELS[m.kind]},{' '}
                        {m.subjectId ? subjectName(m.subjectId) : 'tutte le materie'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Block>
          )}
        </div>
      )}
    </>
  );

  function titleOf(key: string) {
    const known = plan ? data?.templates[plan.kind]?.find((t) => t.key === key) : undefined;
    return known?.title ?? key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  }
}

function PlanEditor({
  kind,
  studentId,
  base,
  onClose,
  onSaved,
}: {
  kind: Kind;
  studentId: string;
  base: StudentPlan | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { call, directory } = useSession();
  const toast = useToast();
  const [measures, setMeasures] = useState<Measure[]>(base?.measures ?? []);
  const form = useRef<HTMLFormElement>(null);
  // Where focus goes after the rows change: a row («Aggiungi», «Togli») or the add button.
  const nextFocus = useRef<number | 'add' | null>(null);
  // Opening the editor moves focus to its first field (A11Y-7).
  useEffect(
    () =>
      focusWhenReady(() =>
        form.current?.querySelector<HTMLElement>('textarea, input:not([type="hidden"]), button'),
      ),
    [],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the rows change.
  useEffect(() => {
    const target = nextFocus.current;
    if (target === null) return;
    nextFocus.current = null;
    focusWhenReady(() =>
      target === 'add'
        ? form.current?.querySelector<HTMLElement>('[data-add-measure]')
        : form.current?.querySelector<HTMLElement>(
            `[data-measure="${target}"] button, [data-measure="${target}"] input`,
          ),
    );
  }, [measures.length]);
  const { data, error } = useLoad(async () => {
    const [templates, years] = await Promise.all([
      call('/student-plan-templates', { schema: PlanTemplatesSchema }),
      call('/school-years', { schema: z.array(SchoolYearSchema) }),
    ]);
    return { templates, years };
  }, [call]);
  if (error) return <ErrorNote error={error} />;
  if (!data) return <Loading />;
  const sections = data.templates[kind] ?? [];
  const year =
    data.years.find((y) => y.startsOn <= todayIso() && todayIso() <= y.endsOn) ?? data.years[0];

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const body = {
      kind,
      schoolYearId: year?.id,
      sections: Object.fromEntries(
        sections.map((s) => [s.key, { text: String(f.get(s.key) ?? '') }]),
      ),
      measures: measures.filter((m) => m.text.trim()).map((m) => ({ ...m, text: m.text.trim() })),
    };
    if (
      await toast.run(
        () => call(`/students/${studentId}/plans`, { method: 'POST', body }),
        'Nuova versione salvata',
      )
    )
      onSaved();
  }

  return (
    <form ref={form} className="form" style={{ marginTop: 16 }} onSubmit={save}>
      <p className="callout accent">
        Stai scrivendo una nuova versione del {PLAN_LABELS[kind]}: le versioni precedenti restano
        consultabili.
      </p>
      {sections.map((s) => (
        <label key={s.key} className="field">
          {s.title}
          <textarea name={s.key} defaultValue={base?.sections[s.key]?.text ?? ''} />
        </label>
      ))}
      {kind === 'pfi' || kind === 'pfp' ? null : (
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600 }}>Misure compensative e dispensative</legend>
          <p className="label">
            I docenti della classe le vedono durante le lezioni e le verifiche.
          </p>
          <div className="stack tight" style={{ marginTop: 8 }}>
            {measures.map((m, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows being edited have no ids yet.
              <div key={i} className="form-row" data-measure={i}>
                <SelectField
                  className="compact"
                  label={`Misura ${i + 1}: tipo`}
                  hideLabel
                  value={m.kind}
                  onChange={(v) =>
                    setMeasures((x) =>
                      x.map((y, j) => (j === i ? { ...y, kind: v as Measure['kind'] } : y)),
                    )
                  }
                  options={[
                    ['compensatory', 'Compensativa'],
                    ['dispensatory', 'Dispensativa'],
                  ]}
                />
                <input
                  className="input small"
                  style={{ flex: '3 1 240px' }}
                  aria-label={`Misura ${i + 1}: testo`}
                  value={m.text}
                  maxLength={500}
                  onChange={(e) =>
                    setMeasures((x) =>
                      x.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)),
                    )
                  }
                />
                <SelectField
                  className="compact"
                  label={`Misura ${i + 1}: materia`}
                  hideLabel
                  value={m.subjectId ?? ''}
                  onChange={(v) =>
                    setMeasures((x) =>
                      x.map((y, j) => (j === i ? { ...y, subjectId: v || null } : y)),
                    )
                  }
                  options={[
                    ['', 'Tutte le materie'],
                    ...(directory?.subjects ?? []).map((s) => [s.id, s.name] as const),
                  ]}
                />
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => {
                    // The row that takes this place, or the add button when it was the last.
                    nextFocus.current = i < measures.length - 1 ? i : 'add';
                    setMeasures((x) => x.filter((_, j) => j !== i));
                  }}
                >
                  Togli<span className="sr-only"> la misura {i + 1}</span>
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn small line"
              style={{ width: 'fit-content' }}
              data-add-measure
              onClick={() => {
                nextFocus.current = measures.length;
                setMeasures((x) => [...x, { kind: 'compensatory', text: '', subjectId: null }]);
              }}
            >
              Aggiungi una misura
            </button>
          </div>
        </fieldset>
      )}
      <div className="actions">
        <button type="submit" className="btn accent">
          Salva la nuova versione
        </button>
        <button type="button" className="btn ghost" onClick={onClose}>
          Annulla
        </button>
      </div>
    </form>
  );
}
