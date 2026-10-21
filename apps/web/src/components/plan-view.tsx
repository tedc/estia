'use client';

import {
  PlanTemplatesSchema,
  SchoolYearSchema,
  type StudentPlan,
  StudentPlanSchema,
  StudentPlanVersionSchema,
} from '@registro/contracts';
import { type FormEvent, useState } from 'react';
import { z } from 'zod';
import { formatDate, formatInstant, MEASURE_LABELS, PLAN_LABELS, todayIso } from '@/lib/format';
import { useSession } from './session';
import { useToast } from './toast';
import { Block, Empty, ErrorNote, Loading } from './ui';
import { useLoad } from './use-load';

type Kind = 'pei' | 'pdp' | 'pfi';

const STAGE_LABELS: Record<string, string> = {
  initial: 'Approvazione iniziale',
  interim_review: 'Verifica intermedia',
  final_review: 'Verifica finale',
};

/** Where a version is: written, approved, taken by the family; with the action that is due. */
function PlanFlow({
  plan,
  canWrite,
  mySignature,
  family,
  onApprove,
  onSign,
}: {
  plan: StudentPlan;
  canWrite: boolean;
  mySignature: StudentPlan['signatures'][number] | null;
  family: boolean;
  onApprove: () => void;
  onSign: (kind: 'acknowledged' | 'signed') => void;
}) {
  const a = plan.approval;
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
        <li className={plan.signatures.length ? 'done' : a ? 'cur' : ''}>
          <span className="n" aria-hidden="true">
            {plan.signatures.length ? '✓' : '3'}
          </span>
          <div>
            Condivisione con la famiglia
            <small>
              {plan.signatures.length
                ? plan.signatures
                    .map(
                      (x) =>
                        `${x.displayName}: ${x.kind === 'signed' ? 'firmato' : 'presa visione'} il ${formatInstant(x.signedAt)}`,
                    )
                    .join('; ')
                : a
                  ? 'In attesa della firma o della presa visione'
                  : 'Dopo l’approvazione'}
            </small>
            {family && a && !mySignature ? (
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
  /** Which plans this page shows: PEI and PDP, or the PFI. */
  kinds?: Kind[];
}) {
  const { call, subjectName, directory, me, can } = useSession();
  const toast = useToast();
  const [chosen, setChosen] = useState<string | null>(null);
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

  if (editing)
    return (
      <PlanEditor
        kind={editing}
        studentId={studentId}
        base={plan?.kind === editing ? plan : null}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          setChosen(null);
          void reload();
        }}
      />
    );

  return (
    <>
      <div className="actions" style={{ marginTop: 16, justifyContent: 'space-between' }}>
        <div className="actions">
          {versions.map((v) => (
            <button
              key={v.id}
              type="button"
              className={`btn small ${v.id === plan?.id ? '' : 'line'}`}
              onClick={() => setChosen(v.id)}
            >
              {PLAN_LABELS[v.kind]} v{v.version}
            </button>
          ))}
        </div>
        {canWrite ? (
          <div className="actions">
            {[...kinds].reverse().map((k) => (
              <button
                key={k}
                type="button"
                className="btn small line"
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
            <label className="field">
              Momento
              <select name="stage">
                {Object.entries(STAGE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Approvata il
              <input
                type="date"
                name="decidedOn"
                defaultValue={todayIso()}
                max={todayIso()}
                required
              />
            </label>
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
          {plan.kind === 'pfi' ? null : (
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
    <form className="form" style={{ marginTop: 16 }} onSubmit={save}>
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
      {kind === 'pfi' ? null : (
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontWeight: 600 }}>Misure compensative e dispensative</legend>
          <p className="label">
            I docenti della classe le vedono durante le lezioni e le verifiche.
          </p>
          <div className="stack tight" style={{ marginTop: 8 }}>
            {measures.map((m, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows being edited have no ids yet.
              <div key={i} className="form-row">
                <select
                  className="input small"
                  style={{ width: 'auto' }}
                  aria-label="Tipo di misura"
                  value={m.kind}
                  onChange={(e) =>
                    setMeasures((x) =>
                      x.map((y, j) =>
                        j === i ? { ...y, kind: e.target.value as Measure['kind'] } : y,
                      ),
                    )
                  }
                >
                  <option value="compensatory">Compensativa</option>
                  <option value="dispensatory">Dispensativa</option>
                </select>
                <input
                  className="input small"
                  style={{ flex: '3 1 240px' }}
                  aria-label="Misura"
                  value={m.text}
                  maxLength={500}
                  onChange={(e) =>
                    setMeasures((x) =>
                      x.map((y, j) => (j === i ? { ...y, text: e.target.value } : y)),
                    )
                  }
                />
                <select
                  className="input small"
                  style={{ width: 'auto' }}
                  aria-label="Materia"
                  value={m.subjectId ?? ''}
                  onChange={(e) =>
                    setMeasures((x) =>
                      x.map((y, j) => (j === i ? { ...y, subjectId: e.target.value || null } : y)),
                    )
                  }
                >
                  <option value="">Tutte le materie</option>
                  {(directory?.subjects ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn small ghost"
                  onClick={() => setMeasures((x) => x.filter((_, j) => j !== i))}
                >
                  Togli
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn small line"
              style={{ width: 'fit-content' }}
              onClick={() =>
                setMeasures((x) => [...x, { kind: 'compensatory', text: '', subjectId: null }])
              }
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
