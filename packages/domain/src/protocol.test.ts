import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TITOLARIO,
  dailyRegisterCsv,
  isTitolarioCode,
  parentTitolarioCode,
  protocolSignature,
  protocolYearOf,
} from './protocol';

describe('protocol', () => {
  it('accepts hierarchical titolario codes and finds the parent', () => {
    expect(isTitolarioCode('I')).toBe(true);
    expect(isTitolarioCode('VII.4')).toBe(true);
    expect(isTitolarioCode('I.3.2')).toBe(true);
    expect(isTitolarioCode('I.0')).toBe(false);
    expect(isTitolarioCode('i.3')).toBe(false);
    expect(isTitolarioCode('I.3.')).toBe(false);
    expect(parentTitolarioCode('I.3.2')).toBe('I.3');
    expect(parentTitolarioCode('I')).toBeNull();
  });

  it('ships a default titolario whose classes all have their title', () => {
    const codes = new Set(DEFAULT_TITOLARIO.map((c) => c.code));
    expect(codes.size).toBe(DEFAULT_TITOLARIO.length);
    for (const c of DEFAULT_TITOLARIO) {
      expect(isTitolarioCode(c.code)).toBe(true);
      const parent = parentTitolarioCode(c.code);
      if (parent) expect(codes.has(parent)).toBe(true);
    }
  });

  it('numbers by calendar year with seven digits', () => {
    expect(protocolYearOf('2026-12-31')).toBe(2026);
    expect(protocolSignature(12, 2026)).toBe('0000012/2026');
    expect(protocolSignature(12_345_678, 2027)).toBe('12345678/2027');
  });

  it('writes the daily register by number, annulled entries marked', () => {
    const base = {
      year: 2026,
      registeredAt: new Date('2026-10-21T08:15:00Z'),
      direction: 'incoming' as const,
      correspondent: 'Ufficio scolastico regionale',
      subject: 'Nota sugli organici',
      classificationCode: 'VII.1',
      senderReference: '1234',
      senderDate: '2026-10-20',
      documentSha256: 'a'.repeat(64),
      cancelledAt: null,
      cancellationReason: null,
      cancellationAuthorization: null,
    };
    const csv = dailyRegisterCsv([
      {
        ...base,
        number: 2,
        direction: 'outgoing',
        cancelledAt: new Date('2026-10-21T09:00:00Z'),
        cancellationReason: 'Registrato due volte',
        cancellationAuthorization: 'Autorizzazione del DSGA n. 3',
      },
      { ...base, number: 1 },
    ]);
    const lines = csv.replace('﻿', '').trim().split('\r\n');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toMatch(/^0000001\/2026;21\/10\/2026, 10:15:00;Entrata;/);
    expect(lines[2]).toContain('Uscita');
    expect(lines[2]).toContain('Registrato due volte;Autorizzazione del DSGA n. 3');
  });
});
