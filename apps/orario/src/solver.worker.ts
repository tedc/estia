/// <reference lib="webworker" />
import { type SolverInput, solveTimetable } from '@registro/domain/src/timetable-solver';

/**
 * The generator in a worker of the browser: the page stays usable while it searches. The same
 * function as the register's (`solveTimetable`); the page only sends the input and waits.
 */
declare const self: DedicatedWorkerGlobalScope;

self.onmessage = (event: MessageEvent<{ input: SolverInput }>) => {
  const result = solveTimetable({
    ...event.data.input,
    onProgress: (done, total) => self.postMessage({ kind: 'progress', done, total }),
  });
  self.postMessage({ kind: 'done', result });
};
