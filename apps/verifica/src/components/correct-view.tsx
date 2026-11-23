'use client';

import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import {
  type CorrectedPaper,
  EXERCISE_KIND_LABELS,
  type ExerciseAnswer,
  type GradeScale,
  isAutoCorrected,
  letterOf,
  newCorrectedPaper,
  parseFill,
  type Row,
  scorePaper,
  type VersionExercise,
  versionExercises,
  versionName,
} from '@registro/test-paper';
import { Block, Empty, Scroll } from '@registro/ui/blocks';
import { SelectField } from '@registro/ui/fields';
import { useMemo, useState } from 'react';
import type { RegisterAssessment, RegisterGateway, RegisterGrading } from '../register-gateway';
import { type ScoredPaper, scoreAll } from '../scoring';
import type { AssessmentWork } from '../work';
import { GridEditor } from './grid-editor';
import { RichText } from './rich-text';
import { SendPanel } from './send-panel';

const n = (x: number) => String(x).replace('.', ',');

const VERSIONS = [
  ['A', 'Fila A'],
  ['B', 'Fila B'],
  ['A-s', 'Fila A, semplificata'],
  ['B-s', 'Fila B, semplificata'],
] as const;
type VersionKey = (typeof VERSIONS)[number][0];
const keyOf = (v: { row: Row; simplified: boolean }): VersionKey =>
  `${v.row}${v.simplified ? '-s' : ''}` as VersionKey;
const versionOfKey = (k: VersionKey) => ({ row: k[0] as Row, simplified: k.endsWith('-s') });

function ScaleEditor({
  scale,
  fromRegister,
  onChange,
}: {
  scale: GradeScale;
  fromRegister: boolean;
  onChange: (scale: GradeScale) => void;
}) {
  if (fromRegister)
    return (
      <p className="muted small-text">
        Scala della scuola, dal registro: voti da {scale.min} a {scale.max}, il «+» vale{' '}
        {n(scale.plusValue)}, il «-» vale {n(scale.minusValue)}.
      </p>
    );
  // Every value the register accepts (0 to 0.5, by 0.05), so a file keeps its school's scale.
  const values = Array.from({ length: 11 }, (_, i) => String(Math.round(i * 5) / 100)).map(
    (v) => [v, n(Number(v))] as const,
  );
  return (
    <div className="ep-inline wrap">
      <SelectField
        label="Quanto vale il «+»"
        value={String(scale.plusValue)}
        options={values}
        onChange={(v) => onChange({ ...scale, plusValue: Number(v) })}
      />
      <SelectField
        label="Quanto vale il «-»"
        value={String(scale.minusValue)}
        options={values}
        onChange={(v) => onChange({ ...scale, minusValue: Number(v) })}
      />
    </div>
  );
}

function AnswerInput({
  v,
  answer,
  onChange,
  label,
}: {
  v: VersionExercise;
  answer: ExerciseAnswer | undefined;
  onChange: (a: ExerciseAnswer) => void;
  label: string;
}) {
  const e = v.exercise;
  switch (e.kind) {
    case 'choice': {
      const chosen = answer?.kind === 'choice' ? answer.chosen : [];
      return (
        <fieldset className="tabs">
          <legend className="sr-only">{label}: lettere scelte</legend>
          {(v.choice?.options ?? []).map((_, i) => (
            <button
              key={letterOf(i)}
              type="button"
              aria-pressed={chosen.includes(i)}
              onClick={() =>
                onChange({
                  kind: 'choice',
                  chosen: chosen.includes(i) ? chosen.filter((x) => x !== i) : [...chosen, i],
                })
              }
            >
              {letterOf(i)}
            </button>
          ))}
        </fieldset>
      );
    }
    case 'true_false': {
      const chosen = answer?.kind === 'true_false' ? answer.chosen : {};
      return (
        <div className="ca-list">
          {v.statementOrder.map((id, i) => (
            <fieldset key={id} className="tabs">
              <legend className="ca-legend">
                {label}, {String.fromCharCode(97 + i)}.
              </legend>
              {([true, false] as const).map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={chosen[id] === value}
                  onClick={() =>
                    onChange({ kind: 'true_false', chosen: { ...chosen, [id]: value } })
                  }
                >
                  {value ? 'V' : 'F'}
                </button>
              ))}
            </fieldset>
          ))}
        </div>
      );
    }
    case 'fill': {
      const written = answer?.kind === 'fill' ? answer.written : [];
      const blanks = parseFill(e.text).flatMap((s) => (s.kind === 'blank' ? [s] : []));
      return (
        <div className="ca-list">
          {blanks.map((b, i) => (
            <label key={b.index} className="field field-number">
              {label}, lacuna {i + 1}
              <input
                value={written[i] ?? ''}
                maxLength={200}
                autoComplete="off"
                onChange={(ev) => {
                  const next = [...written];
                  while (next.length < blanks.length) next.push('');
                  next[i] = ev.currentTarget.value;
                  onChange({ kind: 'fill', written: next });
                }}
              />
            </label>
          ))}
        </div>
      );
    }
    case 'match': {
      const chosen = answer?.kind === 'match' ? answer.chosen : {};
      return (
        <div className="ca-list">
          {e.pairs.map((p, i) => (
            <SelectField
              key={p.id}
              label={`${label}, ${i + 1}.`}
              placeholder="—"
              value={chosen[p.id] ?? null}
              options={v.rightOrder.map((id, j) => [id, letterOf(j)] as const)}
              onChange={(id) => onChange({ kind: 'match', chosen: { ...chosen, [p.id]: id } })}
            />
          ))}
        </div>
      );
    }
    case 'order': {
      const positions = answer?.kind === 'order' ? answer.positions : {};
      return (
        <div className="ca-list">
          {v.shownOrder.map((id) => {
            const item = e.items.find((x) => x.id === id);
            return (
              <label key={id} className="field field-number">
                {label}: «{item?.text}»
                <input
                  type="number"
                  min={1}
                  max={e.items.length}
                  value={positions[id] ?? ''}
                  onChange={(ev) => {
                    const p = ev.currentTarget.valueAsNumber;
                    const next = { ...positions };
                    if (Number.isInteger(p) && p >= 1 && p <= e.items.length) next[id] = p;
                    else delete next[id];
                    onChange({ kind: 'order', positions: next });
                  }}
                />
              </label>
            );
          })}
        </div>
      );
    }
    default:
      return null;
  }
}

function PaperCorrector({
  scored,
  onChange,
  onDelete,
}: {
  scored: ScoredPaper;
  onChange: (p: CorrectedPaper) => void;
  onDelete: () => void;
}) {
  const { paper, version } = scored;
  const score = scorePaper(version, paper);
  return (
    <Block
      title={`Elaborato ${paper.number}`}
      hint={`${versionName(paper)} · ${n(scored.points)} su ${n(scored.maxPoints)} · voto proposto ${scored.written}`}
      action={
        <button type="button" className="btn small danger" onClick={onDelete}>
          <TrashIcon size={14} aria-hidden="true" /> Togli
        </button>
      }
    >
      <ol className="ca-exercises">
        {versionExercises(version).map((v) => {
          const s = score.exercises.find((x) => x.exerciseId === v.exercise.id);
          const label = `Esercizio ${v.number}`;
          const auto = isAutoCorrected(v.exercise);
          const manual = paper.manualPoints[v.exercise.id];
          return (
            <li key={v.exercise.id} className={`ca-exercise${s?.waiting ? ' waiting' : ''}`}>
              <div className="ca-head">
                <strong>
                  {v.number}. {EXERCISE_KIND_LABELS[v.exercise.kind]}
                </strong>
                <span className="ca-prompt">
                  <RichText text={v.exercise.prompt} />
                </span>
                <span className="ca-score" aria-live="polite">
                  {s?.waiting ? 'da valutare' : `${n(s?.points ?? 0)} / ${n(v.exercise.points)}`}
                </span>
              </div>
              {auto ? (
                <AnswerInput
                  v={v}
                  label={label}
                  answer={paper.answers[v.exercise.id]}
                  onChange={(a) =>
                    onChange({ ...paper, answers: { ...paper.answers, [v.exercise.id]: a } })
                  }
                />
              ) : null}
              <label className="field field-number">
                {auto ? `${label}: punti a mano (al posto del conto)` : `${label}: punti`}
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={v.exercise.points}
                  step={0.25}
                  value={manual ?? ''}
                  onChange={(ev) => {
                    const p = ev.currentTarget.valueAsNumber;
                    const next = { ...paper.manualPoints };
                    if (Number.isFinite(p))
                      next[v.exercise.id] = Math.min(v.exercise.points, Math.max(0, p));
                    else delete next[v.exercise.id];
                    onChange({ ...paper, manualPoints: next });
                  }}
                />
              </label>
            </li>
          );
        })}
      </ol>
    </Block>
  );
}

export function CorrectView({
  work,
  update,
  grading,
  gateway,
  givePaper,
}: {
  work: AssessmentWork;
  update: (fn: (w: AssessmentWork) => AssessmentWork) => void;
  grading: RegisterGrading | null;
  gateway: RegisterGateway | null;
  /** Inside the register: the saved version as the assessment's paper (TOOL-49). */
  givePaper?: ((assessment: RegisterAssessment) => Promise<boolean>) | null;
}) {
  const scale = grading?.scale ?? work.scale;
  const scored = useMemo(() => scoreAll(work, scale), [work, scale]);
  const [selected, setSelected] = useState<string | null>(work.corrections[0]?.id ?? null);
  const [nextVersion, setNextVersion] = useState<VersionKey>('A');
  const current = scored.find((s) => s.paper.id === selected) ?? null;
  const setPaper = (p: CorrectedPaper) =>
    update((w) => ({ ...w, corrections: w.corrections.map((x) => (x.id === p.id ? p : x)) }));
  return (
    <div className="correct">
      <Block title="Dai punti al voto">
        <ScaleEditor
          scale={scale}
          fromRegister={grading !== null}
          onChange={(s) => update((w) => ({ ...w, scale: s }))}
        />
        <GridEditor
          grid={work.grid}
          scale={scale}
          onChange={(grid) => update((w) => ({ ...w, grid }))}
        />
      </Block>

      <Block
        title="Elaborati"
        hint="Numerati, senza nomi: il nome si sceglie solo quando mandi i voti al registro."
      >
        <div className="ep-inline wrap">
          <SelectField
            label="Versione dell’elaborato"
            value={nextVersion}
            options={VERSIONS}
            onChange={setNextVersion}
          />
          <button
            type="button"
            className="btn accent"
            onClick={() => {
              const p = newCorrectedPaper(work.corrections, versionOfKey(nextVersion));
              update((w) => ({ ...w, corrections: [...w.corrections, p] }));
              setSelected(p.id);
            }}
          >
            <PlusIcon size={16} aria-hidden="true" /> Nuovo elaborato
          </button>
        </div>
        {scored.length === 0 ? (
          <Empty title="Nessun elaborato ancora.">
            Per ogni compito che correggi: «Nuovo elaborato», poi segna le risposte.
          </Empty>
        ) : (
          <Scroll>
            <table className="table ca-table">
              <caption className="sr-only">Elaborati corretti con il voto proposto</caption>
              <thead>
                <tr>
                  <th scope="col">Elaborato</th>
                  <th scope="col">Versione</th>
                  <th scope="col">Punti</th>
                  <th scope="col">%</th>
                  <th scope="col">Voto proposto</th>
                  <th scope="col">
                    <span className="sr-only">Azioni</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {scored.map((s) => (
                  <tr key={s.paper.id} aria-current={s.paper.id === selected ? 'true' : undefined}>
                    <th scope="row">Elaborato {s.paper.number}</th>
                    <td>{versionName(s.paper)}</td>
                    <td>
                      {n(s.points)} / {n(s.maxPoints)}
                    </td>
                    <td>{n(s.percent)}</td>
                    <td>
                      <strong>{s.written}</strong>
                      {s.complete ? null : <span className="muted"> (da finire)</span>}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn small line"
                        aria-pressed={s.paper.id === selected}
                        onClick={() => setSelected(s.paper.id)}
                      >
                        Correggi<span className="sr-only"> l’elaborato {s.paper.number}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        )}
        {current ? (
          <div className="ca-version">
            <SelectField
              label={`Versione dell’elaborato ${current.paper.number}`}
              value={keyOf(current.paper)}
              options={VERSIONS}
              onChange={(k) => setPaper({ ...current.paper, ...versionOfKey(k), answers: {} })}
              hint="Cambiando versione le risposte segnate si azzerano: le lettere cambiano."
            />
          </div>
        ) : null}
      </Block>

      {current ? (
        <PaperCorrector
          scored={current}
          onChange={setPaper}
          onDelete={() => {
            update((w) => ({
              ...w,
              corrections: w.corrections.filter((x) => x.id !== current.paper.id),
            }));
            setSelected(null);
          }}
        />
      ) : null}

      {gateway ? (
        <SendPanel
          gateway={gateway}
          scored={scored}
          grading={grading}
          work={work}
          givePaper={givePaper}
        />
      ) : null}
    </div>
  );
}
