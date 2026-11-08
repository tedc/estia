import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { schools, staffRequests } from './schema';

/**
 * Requests of the personnel on paper (HYB-9): additive columns only, so every request already
 * stored reads as submitted in the register and every school starts with both forms. Runs
 * without a database; the SQL is in the migration that adds them.
 */
describe('staff requests between paper and register', () => {
  const columnsOf = (table: Parameters<typeof getTableConfig>[0], names: string[]) =>
    getTableConfig(table)
      .columns.filter((c) => names.includes(c.name))
      .map((c) => [c.name, c.getSQLType(), c.notNull, c.default ?? null]);

  it('starts every request in the register, with nothing recorded by the office', () => {
    expect(
      columnsOf(staffRequests, [
        'channel',
        'submitted_on',
        'recorded_by',
        'decision_channel',
        'decided_on',
        'decision_recorded_by',
      ]),
    ).toEqual([
      ['channel', 'text', true, 'register'],
      ['submitted_on', 'date', false, null],
      ['recorded_by', 'text', false, null],
      ['decision_channel', 'text', false, null],
      ['decided_on', 'date', false, null],
      ['decision_recorded_by', 'text', false, null],
    ]);
    const checks = getTableConfig(staffRequests).checks.map((c) => c.name);
    expect(checks).toEqual(
      expect.arrayContaining([
        'staff_requests_channel_check',
        'staff_requests_decision_channel_check',
      ]),
    );
  });

  it('lets every school start with both forms, for submissions and decisions', () => {
    expect(columnsOf(schools, ['staff_request_submission', 'staff_request_decision'])).toEqual([
      ['staff_request_submission', 'text', true, 'both'],
      ['staff_request_decision', 'text', true, 'both'],
    ]);
  });
});
