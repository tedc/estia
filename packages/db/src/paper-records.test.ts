import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { substitutionPaperSignatures } from './schema';

/**
 * The shared pieces of a paper record (HYB-1: `paperRecordColumns`, `standingRecordIndex`) must
 * describe exactly what migration 0192 made for SUB-7: moving the table onto them changes no SQL.
 * Runs without a database.
 */
describe('paper records', () => {
  it('keep the columns, the foreign key and the standing index of 0192', () => {
    const config = getTableConfig(substitutionPaperSignatures);
    expect(
      config.columns.map((c) => [c.name, c.getSQLType(), c.notNull, c.hasDefault ?? false]),
    ).toEqual([
      ['id', 'text', true, false],
      ['school_id', 'text', true, false],
      ['created_at', 'timestamp with time zone', true, true],
      ['substitution_id', 'text', true, false],
      ['recorded_by', 'text', true, false],
      ['cancelled_at', 'timestamp with time zone', false, false],
      ['cancelled_by', 'text', false, false],
      ['cancellation_reason', 'text', false, false],
    ]);
    const foreignKeys = config.foreignKeys.map((fk) => {
      const ref = fk.reference();
      return [fk.getName(), ref.columns.map((c) => c.name), getTableConfig(ref.foreignTable).name];
    });
    expect(foreignKeys).toEqual(
      expect.arrayContaining([
        ['substitution_paper_signatures_recorded_by_users_id_fk', ['recorded_by'], 'users'],
        [
          'substitution_paper_signatures_substitution_fk',
          ['school_id', 'substitution_id'],
          'substitutions',
        ],
      ]),
    );
    const [index] = config.indexes;
    expect(config.indexes).toHaveLength(1);
    expect(index?.config.name).toBe('substitution_paper_signatures_standing_unique');
    expect(index?.config.unique).toBe(true);
    expect(index?.config.columns.map((c) => ('name' in c ? c.name : null))).toEqual([
      'school_id',
      'substitution_id',
    ]);
    expect(index?.config.where).toBeDefined();
  });
});
