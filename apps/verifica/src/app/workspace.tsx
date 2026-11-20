'use client';

import { BookOpenTextIcon, PrinterIcon } from '@phosphor-icons/react';
import {
  buildVersion,
  type Exercise,
  type ExerciseKind,
  newExercise,
  nextId,
  problemsOf,
  type Row,
  sampleCorrections,
  samplePaper,
  type TestPaper,
} from '@registro/test-paper';
import { registerClient, sessionClient } from '@registro/tool-kit';
import {
  type RegisterState,
  type ToolDocumentState,
  ToolWorkspace,
} from '@registro/tool-kit/react';
import { Dialog, Segmented } from '@registro/ui/blocks';
import { Checkbox } from '@registro/ui/fields';
import { useToast } from '@registro/ui/toast';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CorrectView } from '../components/correct-view';
import { ExercisePanel } from '../components/exercise-panel';
import { Sheet } from '../components/sheet';
import { AddExercise, SheetPanel } from '../components/sheet-panel';
import {
  clientGateway,
  type RegisterGateway,
  type RegisterGrading,
  sessionGateway,
} from '../register-gateway';
import { sessionApiUrl, tool } from '../tool';
import { type AssessmentWork, assessmentFile, emptyWork } from '../work';

type View = 'compose' | 'correct';

/** The paper with one exercise changed, moved, copied or taken away: always a new object. */
function withExercises(
  paper: TestPaper,
  fn: (all: { sectionId: string; e: Exercise }[]) => { sectionId: string; e: Exercise }[],
): TestPaper {
  const flat = paper.sections.flatMap((s) => s.exercises.map((e) => ({ sectionId: s.id, e })));
  const next = fn(flat);
  return {
    ...paper,
    sections: paper.sections.map((s) => ({
      ...s,
      exercises: next.filter((x) => x.sectionId === s.id).map((x) => x.e),
    })),
  };
}

/** A copy of an exercise with new ids for itself and its rows. */
function copyOf(paper: TestPaper, e: Exercise): Exercise {
  const id = nextId(paper, 'e');
  let item = Number(nextId(paper, 'i').slice(1));
  const fresh = () => `i${item++}`;
  switch (e.kind) {
    case 'true_false':
      return { ...e, id, statements: e.statements.map((x) => ({ ...x, id: fresh() })) };
    case 'match':
      return { ...e, id, pairs: e.pairs.map((x) => ({ ...x, id: fresh() })) };
    case 'order':
      return { ...e, id, items: e.items.map((x) => ({ ...x, id: fresh() })) };
    default:
      return { ...e, id };
  }
}

/** The register as a gateway: from outside with the token, from inside with the session. */
function useGateway(register: { state: RegisterState }): {
  gateway: RegisterGateway | null;
  inside: string | null;
} {
  const [inside, setInside] = useState<{ gateway: RegisterGateway; school: string } | null>(null);
  useEffect(() => {
    if (!sessionApiUrl) return;
    const probe = sessionClient(sessionApiUrl);
    void probe
      .get('/me/school')
      .then((answer) => {
        if (!answer.ok) return;
        setInside({
          gateway: sessionGateway(sessionClient(sessionApiUrl as string, answer.data.schoolId)),
          school: answer.data.schoolName,
        });
      })
      .catch(() => undefined);
  }, []);
  const outside = useMemo(() => {
    const r = tool.config.register;
    return r && register.state.status === 'connected'
      ? clientGateway(registerClient(r, register.state.connection))
      : null;
  }, [register.state]);
  return { gateway: inside?.gateway ?? outside, inside: inside?.school ?? null };
}

function Composer({
  doc,
  register,
}: {
  doc: ToolDocumentState<AssessmentWork>;
  register: { state: RegisterState };
}) {
  const work = doc.data;
  const paper = work.paper;
  const toast = useToast();
  const [view, setView] = useState<View>('compose');
  const [row, setRow] = useState<Row>('A');
  const [simplified, setSimplified] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [askSample, setAskSample] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const { gateway, inside } = useGateway(register);
  const [grading, setGrading] = useState<RegisterGrading | null>(null);

  useEffect(() => {
    setGrading(null);
    if (!gateway) return;
    gateway
      .grading()
      .then(setGrading)
      .catch(() => setGrading(null));
  }, [gateway]);

  const version = useMemo(() => buildVersion(paper, { row, simplified }), [paper, row, simplified]);
  const problems = useMemo(() => problemsOf(paper), [paper]);
  const scale = grading?.scale ?? work.scale;
  const flat = paper.sections.flatMap((s) => s.exercises);
  const index = flat.findIndex((e) => e.id === selected);
  const current = index >= 0 ? flat[index] : undefined;

  const setPaper = (fn: (p: TestPaper) => TestPaper) =>
    doc.update((w) => ({ ...w, paper: fn(w.paper) }));

  function select(id: string | null) {
    setSelected(id);
    // On a phone the panel is under the sheet: bring it into view, and move the focus there.
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('h2')?.focus());
  }

  function add(kind: ExerciseKind, sectionId: string) {
    const id = nextId(paper, 'e');
    let item = Number(nextId(paper, 'i').slice(1));
    const e = newExercise(kind, id, () => `i${item++}`);
    setPaper((p) => withExercises(p, (all) => [...all, { sectionId, e }]));
    select(id);
  }

  function move(by: -1 | 1) {
    if (!current) return;
    setPaper((p) =>
      withExercises(p, (all) => {
        const i = all.findIndex((x) => x.e.id === current.id);
        const j = i + by;
        const here = all[i];
        const there = all[j];
        if (!here || !there) return all;
        const next = [...all];
        // Across a section boundary it joins the next section; inside one it swaps.
        if (there.sectionId !== here.sectionId) next[i] = { ...here, sectionId: there.sectionId };
        else [next[i], next[j]] = [there, here];
        return next;
      }),
    );
  }

  const newItemId = (() => {
    let item = Number(nextId(paper, 'i').slice(1));
    return () => `i${item++}`;
  })();

  function loadSample() {
    doc.update(() => ({ ...emptyWork(), paper: samplePaper(), corrections: sampleCorrections() }));
    setSelected(null);
    setAskSample(false);
    toast.ok('Caricata la verifica d’esempio (inventata).');
  }

  return (
    <div className="verifica">
      <div className="v-bar no-print">
        <Segmented
          label="Che cosa fai"
          value={view}
          options={[
            ['compose', 'Componi'],
            ['correct', 'Correggi'],
          ]}
          onChange={setView}
        />
        <button
          type="button"
          className="btn ghost"
          onClick={() =>
            flat.length > 0 || paper.header.title ? setAskSample(true) : loadSample()
          }
        >
          <BookOpenTextIcon size={16} aria-hidden="true" /> Carica l’esempio
        </button>
        {inside ? <span className="v-inside">Nel registro: {inside}</span> : null}
      </div>

      {view === 'compose' ? (
        <>
          <div className="v-bar v-print-bar no-print">
            <Segmented
              label="Fila"
              value={row}
              options={[
                ['A', 'Fila A'],
                ['B', 'Fila B'],
              ]}
              onChange={setRow}
            />
            <Checkbox checked={simplified} onChange={setSimplified}>
              Versione semplificata
            </Checkbox>
            <Checkbox checked={showKey} onChange={setShowKey}>
              Con le soluzioni
            </Checkbox>
            <button type="button" className="btn accent" onClick={() => window.print()}>
              <PrinterIcon size={16} aria-hidden="true" /> Stampa o salva in PDF
            </button>
          </div>
          <div className="composer">
            <div className="canvas">
              <Sheet
                version={version}
                showKey={showKey}
                editable
                selectedId={selected}
                onSelect={(id) => select(id === selected ? null : id)}
                onHeaderChange={(header) => setPaper((p) => ({ ...p, header }))}
                grid={work.grid}
                scale={scale}
              />
            </div>
            <div className="panel no-print" ref={panel}>
              {current ? (
                <ExercisePanel
                  key={current.id}
                  exercise={current}
                  number={index + 1}
                  first={index === 0}
                  last={index === flat.length - 1}
                  newItemId={newItemId}
                  onChange={(e) =>
                    setPaper((p) =>
                      withExercises(p, (all) =>
                        all.map((x) => (x.e.id === e.id ? { ...x, e } : x)),
                      ),
                    )
                  }
                  onMove={move}
                  onDuplicate={() => {
                    const copy = copyOf(paper, current);
                    setPaper((p) =>
                      withExercises(p, (all) => {
                        const i = all.findIndex((x) => x.e.id === current.id);
                        const next = [...all];
                        next.splice(i + 1, 0, { sectionId: all[i]?.sectionId ?? 's1', e: copy });
                        return next;
                      }),
                    );
                    select(copy.id);
                  }}
                  onDelete={() => {
                    setPaper((p) =>
                      withExercises(p, (all) => all.filter((x) => x.e.id !== current.id)),
                    );
                    // The papers already corrected keep their answers to other exercises.
                    select(null);
                    toast.ok(`Esercizio ${index + 1} eliminato.`);
                  }}
                  onClose={() => select(null)}
                />
              ) : (
                <>
                  <AddExercise sections={paper.sections} onAdd={add} />
                  <SheetPanel
                    paper={paper}
                    problems={problems}
                    onChange={(p) => setPaper(() => p)}
                    newSectionId={() => nextId(paper, 's')}
                  />
                </>
              )}
            </div>
          </div>
        </>
      ) : (
        <CorrectView work={work} update={doc.update} grading={grading} gateway={gateway} />
      )}

      {askSample ? (
        <Dialog title="Caricare l’esempio?" onClose={() => setAskSample(false)}>
          <p>
            La verifica che hai sul foglio viene sostituita da quella d’esempio. Se ti serve, prima
            «Salva su file».
          </p>
          <div className="tool-actions">
            <button type="button" className="btn accent" onClick={loadSample}>
              Sostituisci con l’esempio
            </button>
            <button type="button" className="btn line" onClick={() => setAskSample(false)}>
              Annulla
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

/** «Verifica»: the sheet in the middle as it will print, the panel of the exercise beside it. */
export function Workspace() {
  return (
    <ToolWorkspace spec={assessmentFile} titleOf={(w) => w.paper.header.title || 'verifica'}>
      {(doc, register) => <Composer doc={doc} register={register} />}
    </ToolWorkspace>
  );
}
