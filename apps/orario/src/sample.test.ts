import { solveTimetable } from '@registro/domain/src/timetable-solver';
import {
  classLoads,
  prepareWorkbook,
  workbookProblems,
} from '@registro/domain/src/timetable-workbook';
import { readDocument, serializeDocument, wrapDocument } from '@registro/tool-kit';
import { describe, expect, it, vi } from 'vitest';
import { sampleWorkbook } from './sample';
import { timetableFile } from './tool';

vi.setConfig({ testTimeout: 60_000 });

describe('the sample school', () => {
  it('has complete data that fit the week', () => {
    const wb = sampleWorkbook();
    expect(workbookProblems(wb)).toEqual([]);
    for (const c of classLoads(wb)) expect(c.hours).toBeLessThanOrEqual(c.capacity);
    expect(prepareWorkbook(wb, { seed: 1, iterations: 0 }).problems).toEqual([]);
  });

  it('gives a valid timetable with every rule of the tool, campuses included', () => {
    const prepared = prepareWorkbook(sampleWorkbook(), { seed: 1, iterations: 300_000 });
    const result = solveTimetable(prepared.input);
    expect(result.setup).toEqual([]);
    expect(result.violations).toEqual([]);
  });

  it('saves to a file and opens again, valid for the file schema', () => {
    const text = serializeDocument(wrapDocument(timetableFile, sampleWorkbook()));
    const back = readDocument(timetableFile, text);
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.document.data).toEqual(sampleWorkbook());
  });
});
