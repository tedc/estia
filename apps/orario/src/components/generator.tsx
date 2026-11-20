'use client';

import { LightningIcon, StopIcon } from '@phosphor-icons/react';
import {
  describePreparation,
  describeSetup,
  describeViolation,
} from '@registro/domain/src/timetable-drafts';
import type { SolverResult } from '@registro/domain/src/timetable-solver';
import { wishTally } from '@registro/domain/src/timetable-wishes';
import {
  hoursOfPlacements,
  prepareWorkbook,
  type TimetableWorkbook,
  workbookProblems,
} from '@registro/domain/src/timetable-workbook';
import { Block, Stat } from '@registro/ui/blocks';
import { useToast } from '@registro/ui/toast';
import { useRef, useState } from 'react';
import { runSolver, type SolverRun } from '../lib/run-solver';
import type { TimetableState, UpdateWork } from '../lib/timetable-state';

const intIn = (text: string, min: number, max: number, fallback: number) => {
  const n = Number(text);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

/**
 * «Genera»: the generator of the register, in a worker of the browser, with a most of moves and
 * of seconds; the locked hours stay where they are. Then the report: what the data do not allow,
 * the hard rules broken (none for a valid timetable), the preferences by cost.
 */
export function Generator({
  wb,
  update,
  state,
  onDone,
}: {
  wb: TimetableWorkbook;
  update: UpdateWork;
  state: TimetableState;
  onDone: () => void;
}) {
  const toast = useToast();
  const [seed, setSeed] = useState(String(wb.timetable?.seed ?? 1));
  const [moves, setMoves] = useState('300000');
  const [seconds, setSeconds] = useState('20');
  const [progress, setProgress] = useState<number | null>(null);
  const [last, setLast] = useState<SolverResult | null>(null);
  const run = useRef<SolverRun | null>(null);
  const dataProblems = workbookProblems(wb);
  const { names } = state;
  const locked = wb.timetable?.locked.length ?? 0;

  async function generate() {
    const s = intIn(seed, 0, 2_147_483_647, 1);
    const iterations = intIn(moves, 1000, 5_000_000, 300_000);
    const budget = intIn(seconds, 1, 600, 20) * 1000;
    const prepared = prepareWorkbook(wb, { seed: s, iterations, timeBudgetMs: budget });
    if (prepared.problems.length > 0) {
      toast.error(new Error(prepared.problems.map((p) => describePreparation(p, names)).join(' ')));
      return;
    }
    setProgress(0);
    setLast(null);
    run.current = runSolver(prepared.input, (done, total) => setProgress(done / total));
    try {
      const result = await run.current.result;
      setLast(result);
      if (result.setup.length > 0) {
        toast.error(new Error('I dati non permettono un orario: vedi il resoconto.'));
        return;
      }
      update((w) => ({
        ...w,
        timetable: {
          seed: s,
          iterations,
          hours: hoursOfPlacements(result.placements, prepared.lessonPosts),
          locked: w.timetable?.locked ?? [],
          generatedAt: new Date().toISOString(),
          edited: false,
        },
      }));
      toast.ok(
        result.ok
          ? 'Orario generato: nessuna regola rigida violata.'
          : `Orario generato con ${result.violations.length} regole rigide violate: vedi il resoconto.`,
      );
      onDone();
    } catch (e) {
      toast.error(e);
    } finally {
      run.current = null;
      setProgress(null);
    }
  }

  const report = last ?? state.evaluation;
  const tally =
    report && report.setup.length === 0 && state.evaluation
      ? wishTally(state.prepared.input, state.placements)
      : null;
  return (
    <div className="stack">
      <Block title="Genera l’orario" hint="Lo stesso motore del registro, qui nel browser">
        {dataProblems.length > 0 ? (
          <div className="callout amber" role="status">
            Prima sistema i dati: {dataProblems[0]}
            {dataProblems.length > 1 ? ` (e altri ${dataProblems.length - 1})` : ''}
          </div>
        ) : null}
        <div className="form-grid">
          <label className="field">
            Seme (stesso seme e stessi dati, stesso orario)
            <input
              className="input num-input"
              type="number"
              min={0}
              value={seed}
              onChange={(e) => setSeed(e.currentTarget.value)}
            />
          </label>
          <label className="field">
            Tentativi (più sono, meglio è, più tempo serve)
            <input
              className="input num-input"
              type="number"
              min={1000}
              max={5000000}
              step={50000}
              value={moves}
              onChange={(e) => setMoves(e.currentTarget.value)}
            />
          </label>
          <label className="field">
            Tempo massimo in secondi
            <input
              className="input num-input"
              type="number"
              min={1}
              max={600}
              value={seconds}
              onChange={(e) => setSeconds(e.currentTarget.value)}
            />
          </label>
        </div>
        {locked > 0 ? (
          <p className="muted">{locked} ore bloccate restano dove sono; le altre si rigenerano.</p>
        ) : null}
        <div className="tool-actions">
          <button
            type="button"
            className="btn accent"
            disabled={progress !== null || dataProblems.length > 0}
            onClick={() => void generate()}
          >
            <LightningIcon size={16} aria-hidden="true" />{' '}
            {wb.timetable ? 'Genera di nuovo' : 'Genera'}
          </button>
          {progress !== null ? (
            <button type="button" className="btn line" onClick={() => run.current?.cancel()}>
              <StopIcon size={16} aria-hidden="true" /> Ferma
            </button>
          ) : null}
        </div>
        {progress !== null ? (
          <div className="progress-row" role="status" aria-live="polite">
            <label htmlFor="gen-progress">Ricerca in corso</label>
            <progress id="gen-progress" max={1} value={progress} />
            <span className="num">{Math.round(progress * 100)}%</span>
          </div>
        ) : null}
      </Block>
      {report ? (
        <Block
          title="Resoconto"
          hint={wb.timetable?.edited ? 'Con le modifiche a mano' : undefined}
        >
          {report.setup.length > 0 ? (
            <>
              <p className="red-text">I dati non permettono un orario:</p>
              <ul className="problems">
                {report.setup.map((p) => (
                  <li key={JSON.stringify(p)}>{describeSetup(p, names)}</li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <div className="stats">
                <Stat
                  label="Regole rigide violate"
                  value={report.violations.length}
                  tone={report.violations.length ? 'red' : 'green'}
                />
                <Stat label="Ore buche dei docenti" value={report.costs.teacherGaps} />
                <Stat label="Blocchi spezzati" value={report.costs.blocksBroken} />
                <Stat label="Materie ripetute nel giorno" value={report.costs.sameDayRepeats} />
                {tally && tally.total > 0 && wb.settings.acceptsWishes ? (
                  <Stat label="Desiderata rispettati" value={tally.met} of={tally.total} />
                ) : null}
              </div>
              {report.search?.stoppedBy === 'time' ? (
                <p className="muted">
                  Fermato dal tempo massimo dopo {report.search.moves.toLocaleString('it-IT')}{' '}
                  tentativi: con più tempo può migliorare.
                </p>
              ) : null}
              {report.violations.length > 0 ? (
                <>
                  <p className="red-text">Regole rigide non rispettate:</p>
                  <ul className="problems">
                    {report.violations.map((v) => (
                      <li key={JSON.stringify(v)}>{describeViolation(v, names)}</li>
                    ))}
                  </ul>
                </>
              ) : (
                <p className="green-text">Nessuna regola rigida violata: l’orario è valido.</p>
              )}
            </>
          )}
        </Block>
      ) : null}
    </div>
  );
}
