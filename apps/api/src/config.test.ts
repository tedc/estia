import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

describe('loadConfig', () => {
  it('applies defaults', () => {
    const config = loadConfig({ DATABASE_URL: 'postgres://u:p@localhost:5432/registro' });
    expect(config.PORT).toBe(3001);
  });

  it('lists every problem at once', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/DATABASE_URL[\s\S]*PORT/);
  });
});
