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
import { formatInstant, MEASURE_LABELS, PLAN_LABELS, todayIso } from '@/lib/format';
import { useSession } from './session';
import { useToast } from './toast';
import { Block, Empty, ErrorNote, Loading } from './ui';
import { useLoad } from './use-load';

type Measure = { kind: 'compensatory' | 'dispensatory'; text: string; subjectId: string | null };

/**
 * PEI and PDP of one student, in versions. Every read is recorded by the API, which also decides
 * who may read (class teachers, guardians) and who may write a new version.
 */
export function PlanView({ studentId }: { studentId: string }) {
  const { call, subjectName, directory } = useSession();
  const [chosen, setChosen] = useState<string | null>(null);
  const [editing, setEditing] = useState<'pei' | 'pdp' | null>(null);
  const { data, error, reload } = useLoad(async () => {
    const [versions, templates] = await Promise.all([
      call(`/students/${studentId}/plans`, { schema: z.array(StudentPlanVersionSchema) }),
      call('/student-plan-templates', { schema: PlanTemplatesSchema }),
    ]);
    const id = chosen ?? versions[versions.length - 1]?.id ?? null;
    const plan = id ? await call(`/student-plans/${id}`, { schema: StudentPlanSchema }) : null;
    return { versions, plan, templates };
  }, [call, studentId, chosen]);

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
            <button type="button" className="btn small line" onClick={() => setEditing('pdp')}>
              Nuova versione del PDP
            </button>
            <button type="button" className="btn small line" onClick={() => setEditing('pei')}>
              Nuova versione del PEI
            </button>
          </div>
        ) : null}
      </div>
      {!plan ? (
        <Empty title="Nessun PEI o PDP.">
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
  kind: 'pei' | 'pdp';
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
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 600 }}>Misure compensative e dispensative</legend>
        <p className="label">I docenti della classe le vedono durante le lezioni e le verifiche.</p>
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
