'use client';

import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import {
  GRADE_STEPS,
  type GradeScale,
  type GradingGrid,
  gridProblems,
  STARTING_BANDS,
  STARTING_LINEAR,
} from '@registro/test-paper';
import { Segmented } from '@registro/ui/blocks';
import { SelectField } from '@registro/ui/fields';

function Num({
  label,
  value,
  onChange,
  min,
  max,
  step,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
}) {
  return (
    <label className="field field-number">
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          const n = e.currentTarget.valueAsNumber;
          if (Number.isFinite(n)) onChange(n);
        }}
      />
    </label>
  );
}

const STEP_LABELS: Record<number, string> = {
  1: 'Al voto intero',
  0.5: 'Al mezzo voto',
  0.25: 'Al quarto (+ e -)',
};

/**
 * From points to grade: a line through the pass mark, or bands of percentages. The teacher's
 * choice (or the school's): every number here can be changed, none is fixed in the tool.
 */
export function GridEditor({
  grid,
  scale,
  onChange,
}: {
  grid: GradingGrid;
  scale: GradeScale;
  onChange: (grid: GradingGrid) => void;
}) {
  const problems = gridProblems(grid, scale);
  return (
    <div className="grid-editor">
      <Segmented
        label="Come si passa dai punti al voto"
        value={grid.kind}
        options={[
          ['linear', 'In proporzione'],
          ['bands', 'A fasce'],
        ]}
        onChange={(kind) =>
          onChange(kind === 'linear' ? { ...STARTING_LINEAR } : structuredClone(STARTING_BANDS))
        }
      />
      {grid.kind === 'linear' ? (
        <div className="ep-inline wrap">
          <Num
            label="Voto con zero punti"
            value={grid.minGrade}
            min={0}
            max={10}
            step={0.5}
            onChange={(minGrade) => onChange({ ...grid, minGrade })}
          />
          <Num
            label="Sufficienza al (%)"
            value={grid.passPercent}
            min={1}
            max={99}
            step={1}
            onChange={(passPercent) => onChange({ ...grid, passPercent })}
          />
          <Num
            label="Voto della sufficienza"
            value={grid.passGrade}
            min={0}
            max={10}
            step={0.5}
            onChange={(passGrade) => onChange({ ...grid, passGrade })}
          />
          <Num
            label="Voto con tutti i punti"
            value={grid.maxGrade}
            min={0}
            max={10}
            step={0.5}
            onChange={(maxGrade) => onChange({ ...grid, maxGrade })}
          />
          <SelectField
            label="Arrotonda"
            value={String(grid.step)}
            options={GRADE_STEPS.map((s) => [String(s), STEP_LABELS[s] ?? String(s)] as const)}
            onChange={(v) => onChange({ ...grid, step: Number(v) as (typeof GRADE_STEPS)[number] })}
          />
        </div>
      ) : (
        <fieldset className="ep-rows">
          <legend>Fasce: dalla percentuale dei punti, il voto</legend>
          {grid.bands.map((b, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: bands have no id; the teacher edits them in place.
            <div className="ep-row" key={i}>
              <Num
                label={`Fascia ${i + 1}: dal (%)`}
                value={b.fromPercent}
                min={0}
                max={100}
                step={1}
                onChange={(fromPercent) =>
                  onChange({
                    ...grid,
                    bands: grid.bands.map((x, j) => (j === i ? { ...x, fromPercent } : x)),
                  })
                }
              />
              <Num
                label="voto"
                value={b.grade}
                min={0}
                max={10}
                step={0.25}
                onChange={(grade) =>
                  onChange({
                    ...grid,
                    bands: grid.bands.map((x, j) => (j === i ? { ...x, grade } : x)),
                  })
                }
              />
              <button
                type="button"
                className="btn ghost small icon"
                aria-label={`Togli la fascia ${i + 1}`}
                disabled={grid.bands.length <= 1}
                onClick={() => onChange({ ...grid, bands: grid.bands.filter((_, j) => j !== i) })}
              >
                <TrashIcon size={14} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn small line"
            onClick={() => {
              const last = grid.bands[grid.bands.length - 1];
              onChange({
                ...grid,
                bands: [
                  ...grid.bands,
                  {
                    fromPercent: Math.min(100, (last?.fromPercent ?? 0) + 5),
                    grade: last?.grade ?? 6,
                  },
                ],
              });
            }}
          >
            <PlusIcon size={14} aria-hidden="true" /> Aggiungi una fascia
          </button>
        </fieldset>
      )}
      {problems.length > 0 ? (
        <ul className="problems" aria-live="polite">
          {problems.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
