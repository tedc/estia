import {
  type SolverInput,
  type SolverResult,
  solveTimetable,
} from '@registro/domain/src/timetable-solver';

export interface SolverRun {
  result: Promise<SolverResult>;
  /** Stops the search now (the worker ends; nothing is kept). */
  cancel: () => void;
}

/**
 * Runs the generator in a worker, with its progress; without workers (an old browser, a test)
 * in the page, after the next paint, so the button still shows it started.
 */
export function runSolver(
  input: SolverInput,
  onProgress: (done: number, total: number) => void,
): SolverRun {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL('../solver.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    worker = null;
  }
  if (!worker) {
    let cancelled = false;
    return {
      result: new Promise((resolve, reject) =>
        setTimeout(() => {
          if (cancelled) reject(new Error('Generazione interrotta.'));
          else resolve(solveTimetable({ ...input, onProgress }));
        }, 30),
      ),
      cancel: () => {
        cancelled = true;
      },
    };
  }
  const w = worker;
  let rejectRun: (e: Error) => void = () => {};
  const result = new Promise<SolverResult>((resolve, reject) => {
    rejectRun = reject;
    w.onmessage = (
      event: MessageEvent<
        { kind: 'progress'; done: number; total: number } | { kind: 'done'; result: SolverResult }
      >,
    ) => {
      if (event.data.kind === 'progress') onProgress(event.data.done, event.data.total);
      else {
        resolve(event.data.result);
        w.terminate();
      }
    };
    w.onerror = () => {
      reject(new Error('Il generatore si è fermato per un errore del browser: riprova.'));
      w.terminate();
    };
  });
  w.postMessage({ input });
  return {
    result,
    cancel: () => {
      w.terminate();
      rejectRun(new Error('Generazione interrotta.'));
    },
  };
}
