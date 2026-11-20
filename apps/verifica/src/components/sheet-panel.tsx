'use client';

import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import {
  EXERCISE_KIND_LABELS,
  EXERCISE_KINDS,
  type ExerciseKind,
  type PaperProblem,
  type Section,
  SHEET_FONTS,
  type SheetLayout,
  type TestPaper,
} from '@registro/test-paper';
import { Checkbox, SelectField } from '@registro/ui/fields';
import { FONT_LABELS } from './sheet';

/** «Aggiungi»: one button per kind of exercise, into a section. */
export function AddExercise({
  sections,
  onAdd,
}: {
  sections: Section[];
  onAdd: (kind: ExerciseKind, sectionId: string) => void;
}) {
  const target = sections[sections.length - 1]?.id ?? 's1';
  return (
    <section className="ep" aria-labelledby="add-title">
      <h2 id="add-title" tabIndex={-1}>
        Aggiungi un esercizio
      </h2>
      <p className="muted small-text">
        Va in fondo all’ultima sezione; poi lo sposti dal suo pannello.
      </p>
      <div className="add-grid">
        {EXERCISE_KINDS.map((k) => (
          <button key={k} type="button" className="btn line" onClick={() => onAdd(k, target)}>
            <PlusIcon size={14} aria-hidden="true" /> {EXERCISE_KIND_LABELS[k]}
          </button>
        ))}
      </div>
    </section>
  );
}

/** The sheet itself: sections, how it reads (DSA), what is still wrong. */
export function SheetPanel({
  paper,
  problems,
  onChange,
  newSectionId,
}: {
  paper: TestPaper;
  problems: PaperProblem[];
  onChange: (paper: TestPaper) => void;
  newSectionId: () => string;
}) {
  const setLayout = (patch: Partial<SheetLayout>) =>
    onChange({ ...paper, layout: { ...paper.layout, ...patch } });
  const setSection = (id: string, patch: Partial<Section>) =>
    onChange({
      ...paper,
      sections: paper.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  return (
    <>
      <section className="ep" aria-labelledby="sections-title">
        <h2 id="sections-title">Sezioni</h2>
        {paper.sections.map((s, i) => (
          <fieldset key={s.id} className="ep-rows">
            <legend>Sezione {i + 1}</legend>
            <label className="field">
              Titolo
              <input
                value={s.title}
                maxLength={300}
                placeholder="Per esempio: Le idee"
                onChange={(e) => setSection(s.id, { title: e.currentTarget.value })}
              />
            </label>
            <label className="field">
              Consegna della sezione
              <textarea
                rows={2}
                value={s.instructions}
                maxLength={2000}
                onChange={(e) => setSection(s.id, { instructions: e.currentTarget.value })}
              />
            </label>
            {paper.sections.length > 1 ? (
              <button
                type="button"
                className="btn small danger"
                onClick={() => {
                  const others = paper.sections.filter((x) => x.id !== s.id);
                  // The exercises of a section taken away go to the one before: nothing is lost.
                  const into = Math.max(0, i - 1);
                  onChange({
                    ...paper,
                    sections: others.map((x, j) =>
                      j === into ? { ...x, exercises: [...x.exercises, ...s.exercises] } : x,
                    ),
                  });
                }}
              >
                <TrashIcon size={14} aria-hidden="true" /> Togli la sezione (gli esercizi restano)
              </button>
            ) : null}
          </fieldset>
        ))}
        <button
          type="button"
          className="btn small line"
          onClick={() =>
            onChange({
              ...paper,
              sections: [
                ...paper.sections,
                { id: newSectionId(), title: '', instructions: '', exercises: [] },
              ],
            })
          }
        >
          <PlusIcon size={14} aria-hidden="true" /> Aggiungi una sezione
        </button>
      </section>

      <section className="ep" aria-labelledby="layout-title">
        <h2 id="layout-title">Come si legge il foglio</h2>
        <p className="muted small-text">
          Di norma: carattere senza grazie, 13 punti, interlinea 1,5, lettere un poco distanziate
          (guida della British Dyslexia Association).
        </p>
        <SelectField
          label="Carattere"
          value={paper.layout.font}
          options={SHEET_FONTS.map((f) => [f, FONT_LABELS[f]] as const)}
          onChange={(font) => setLayout({ font })}
        />
        <SelectField
          label="Grandezza"
          value={String(paper.layout.sizePt)}
          options={['11', '12', '13', '14', '16', '18'].map((s) => [s, `${s} punti`] as const)}
          onChange={(v) => setLayout({ sizePt: Number(v) })}
        />
        <SelectField
          label="Interlinea"
          value={String(paper.layout.lineSpacing)}
          options={['1.3', '1.5', '1.8', '2'].map((s) => [s, s.replace('.', ',')] as const)}
          onChange={(v) => setLayout({ lineSpacing: Number(v) })}
        />
        <Checkbox
          checked={paper.layout.wideSpacing}
          onChange={(wideSpacing) => setLayout({ wideSpacing })}
        >
          Lettere e parole più distanziate
        </Checkbox>
        <Checkbox
          checked={paper.layout.showPoints}
          onChange={(showPoints) => setLayout({ showPoints })}
        >
          I punti sul foglio
        </Checkbox>
        <Checkbox
          checked={paper.header.studentLines}
          onChange={(studentLines) =>
            onChange({ ...paper, header: { ...paper.header, studentLines } })
          }
        >
          Le righe per nome, classe e data
        </Checkbox>
      </section>

      <section className="ep" aria-labelledby="problems-title">
        <h2 id="problems-title">Da sistemare</h2>
        {problems.length === 0 ? (
          <p className="ok-text">Niente: la verifica è pronta da stampare e correggere.</p>
        ) : (
          <ul className="problems">
            {problems.map((p) => (
              <li key={p.message}>{p.message}</li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
