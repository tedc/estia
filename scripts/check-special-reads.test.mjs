import { describe, expect, it } from 'vitest';
import { checkSpecialReads, untracedSpecialReads } from './check-special-reads.mjs';

describe('check-special-reads', () => {
  it('finds specialRelation() inside actions.read', () => {
    const source = [
      'needs(ctx, id) {',
      '  return this.actions.read(ctx, async (tx) => {',
      '    await specialRelation(tx, ctx, id, today);',
      '    return [];',
      '  });',
      '}',
    ].join('\n');
    expect(untracedSpecialReads(source)).toEqual([2]);
  });

  it('accepts a recorded read and a read that does not touch special data', () => {
    const source = [
      'a(ctx) { return this.actions.recordedRead(ctx, refusal, async (tx) => {',
      '  await specialRelation(tx, ctx, id, today); return { result: 1, record }; }); }',
      'b(ctx) { return this.actions.read(ctx, (tx) => tx.select().from(t)); }',
      'c(ctx) { return specialRelation(tx, ctx, id, today); }',
    ].join('\n');
    expect(untracedSpecialReads(source)).toEqual([]);
  });

  it('is not fooled by parentheses in strings and comments', () => {
    const source = [
      "this.actions.read<X>(ctx, async (tx) => { const s = ')'; // )",
      '  /* ) */ return `)`; });',
      'specialRelation(tx, ctx, id, today);',
    ].join('\n');
    expect(untracedSpecialReads(source)).toEqual([]);
  });

  it('passes on the API sources', () => {
    expect(checkSpecialReads()).toEqual([]);
  });
});
