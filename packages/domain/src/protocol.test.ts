import { describe, expect, it } from 'vitest';
import {
  checkSegnaturaCodes,
  DEFAULT_EMERGENCY_RULES,
  DEFAULT_TITOLARIO,
  dailyRegisterCsv,
  emergencySignature,
  emergencyTimeProblem,
  isEmergencyPrefix,
  isTitolarioCode,
  parentTitolarioCode,
  protocolSegnatura,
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

describe('protocolSegnatura', () => {
  const entry = {
    ipaCode: 'istsc_fiis01200x',
    aooCode: 'aoo_fiis01200x',
    registerCode: 'reg_prot',
    number: 1234,
    registeredOn: '2026-10-21',
    direction: 'incoming' as const,
    subject: 'Richiesta di ferie <dal 05/11/2026> & altro',
    classificationCode: 'VII.4',
    documentSha256: 'ab'.repeat(32),
  };

  it('stamps the IPA code, the AOO, the register, number and date (allegato 6)', () => {
    const result = protocolSegnatura(entry);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.text).toBe(
      'istsc_fiis01200x - AOO_FIIS01200X - REG_PROT - 0001234 - 21/10/2026 - E',
    );
    expect(result.xml).toContain('<CodiceAmministrazione>istsc_fiis01200x</CodiceAmministrazione>');
    expect(result.xml).toContain('<NumeroRegistrazione>0001234</NumeroRegistrazione>');
    expect(result.xml).toContain('<DataRegistrazione>2026-10-21</DataRegistrazione>');
    expect(result.xml).toContain('<Classifica>VII.4</Classifica>');
    expect(result.xml).toContain('&lt;dal 05/11/2026&gt; &amp; altro');
    expect(result.xml).toContain(
      `<Impronta algoritmo="SHA-256" codifica="hex">${'ab'.repeat(32)}</Impronta>`,
    );
  });

  it('refuses codes that are not codes', () => {
    expect(protocolSegnatura({ ...entry, ipaCode: 'ist sc' })).toEqual({
      ok: false,
      reason: 'invalid_ipa_code',
    });
    expect(protocolSegnatura({ ...entry, aooCode: '' })).toEqual({
      ok: false,
      reason: 'invalid_aoo_code',
    });
  });
});

describe('emergency register (DPR 445/2000, art. 63)', () => {
  it('numbers with the school prefix, by year or by register', () => {
    const base = { prefix: 'E', registerNumber: 2, number: 3, year: 2026 } as const;
    expect(emergencySignature({ ...base, numbering: 'year' })).toBe('E0000003/2026');
    expect(emergencySignature({ ...base, numbering: 'register' })).toBe('E2-0000003/2026');
    expect(emergencySignature({ ...base, prefix: 'EM', numbering: 'year' })).toBe('EM0000003/2026');
    expect(DEFAULT_EMERGENCY_RULES).toEqual({
      prefix: 'E',
      numbering: 'year',
      openers: ['principal'],
    });
  });

  it('accepts a prefix that cannot be read as an ordinary number', () => {
    expect(isEmergencyPrefix('E')).toBe(true);
    expect(isEmergencyPrefix('RE2')).toBe(true);
    expect(isEmergencyPrefix('2E')).toBe(false);
    expect(isEmergencyPrefix('e')).toBe(false);
    expect(isEmergencyPrefix('EMERGEN')).toBe(false);
  });

  it('keeps entries within the interruption and not in the future', () => {
    const register = {
      startedAt: new Date('2026-10-20T06:00:00Z'),
      endedAt: new Date('2026-10-20T10:00:00Z'),
    };
    const now = new Date('2026-10-21T00:00:00Z');
    expect(emergencyTimeProblem(new Date('2026-10-20T07:00:00Z'), register, now)).toBeNull();
    expect(emergencyTimeProblem(new Date('2026-10-20T05:00:00Z'), register, now)).toBe(
      'before_start',
    );
    expect(emergencyTimeProblem(new Date('2026-10-20T11:00:00Z'), register, now)).toBe('after_end');
    expect(
      emergencyTimeProblem(new Date('2026-10-22T00:00:00Z'), { ...register, endedAt: null }, now),
    ).toBe('in_future');
  });
});

describe('checkSegnaturaCodes', () => {
  it('writes the codes as the segnatura does: IPA lower case, AOO and register upper case', () => {
    expect(
      checkSegnaturaCodes({ ipaCode: ' ISTSC_FIIS01200X ', aooCode: 'aoo_1', registerCode: 'reg' }),
    ).toEqual({
      ok: true,
      codes: { ipaCode: 'istsc_fiis01200x', aooCode: 'AOO_1', registerCode: 'REG' },
    });
  });

  it('refuses spaces, empty codes and codes too long, naming which one', () => {
    const ok = { ipaCode: 'istsc_x', aooCode: 'AOO', registerCode: 'REG' };
    expect(checkSegnaturaCodes({ ...ok, ipaCode: 'i' })).toMatchObject({
      reason: 'invalid_ipa_code',
    });
    expect(checkSegnaturaCodes({ ...ok, aooCode: 'A O O' })).toMatchObject({
      reason: 'invalid_aoo_code',
    });
    expect(checkSegnaturaCodes({ ...ok, registerCode: 'R'.repeat(41) })).toMatchObject({
      reason: 'invalid_register_code',
    });
  });

  it('gives the segnatura the same codes however the school typed them', () => {
    const result = protocolSegnatura({
      ipaCode: 'ISTSC_X',
      aooCode: ' aoo ',
      registerCode: 'reg',
      number: 7,
      registeredOn: '2026-11-08',
      direction: 'outgoing',
      subject: 'Convocazione',
      classificationCode: 'II.1',
      documentSha256: null,
    });
    expect(result).toMatchObject({
      ok: true,
      text: 'istsc_x - AOO - REG - 0000007 - 08/11/2026 - U',
    });
    if (result.ok) expect(result.xml).not.toContain('<Documento>');
  });
});
