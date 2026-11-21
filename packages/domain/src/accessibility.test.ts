import { describe, expect, it } from 'vitest';
import {
  accessibilityAnswerDue,
  accessibilityDaysLeft,
  checkAccessibilityReport,
  checkRecordedReport,
  checkStatementUrl,
  isContactEmail,
} from './accessibility';

describe('accessibility statement and reports (A11Y-16)', () => {
  it('takes a statement only from form.agid.gov.it, over https', () => {
    expect(checkStatementUrl(' https://form.agid.gov.it/view/abc-123 ')).toEqual({
      ok: true,
      url: 'https://form.agid.gov.it/view/abc-123',
    });
    expect(checkStatementUrl('http://form.agid.gov.it/view/abc')).toEqual({
      ok: false,
      reason: 'not_agid',
    });
    expect(checkStatementUrl('https://scuola.example.it/accessibilita')).toEqual({
      ok: false,
      reason: 'not_agid',
    });
    expect(checkStatementUrl('non un indirizzo')).toEqual({ ok: false, reason: 'not_a_url' });
  });

  it('checks a contact address', () => {
    expect(isContactEmail('accessibilita@scuola.example.it')).toBe(true);
    expect(isContactEmail('scuola.example.it')).toBe(false);
    expect(isContactEmail('a b@c.it')).toBe(false);
  });

  it('counts the 30 days to answer', () => {
    const received = new Date('2026-11-01T10:00:00Z');
    expect(accessibilityAnswerDue(received).toISOString()).toBe('2026-12-01T10:00:00.000Z');
    expect(accessibilityDaysLeft(received, received)).toBe(30);
    expect(accessibilityDaysLeft(received, new Date('2026-11-30T12:00:00Z'))).toBe(1);
    expect(accessibilityDaysLeft(received, new Date('2026-12-01T10:00:00Z'))).toBe(0);
    expect(accessibilityDaysLeft(received, new Date('2026-12-03T11:00:00Z'))).toBe(-3);
  });

  it('takes a report with or without a contact, never from a robot', () => {
    expect(checkAccessibilityReport({ body: '  Il menu non si apre con la tastiera. ' })).toEqual({
      ok: true,
      value: { body: 'Il menu non si apre con la tastiera.', contactEmail: null, page: null },
    });
    expect(
      checkAccessibilityReport({
        body: 'Contrasto basso',
        contactEmail: 'mario.rossi@example.it',
        page: '/scuole/TEST00001/albo',
      }),
    ).toMatchObject({ ok: true, value: { contactEmail: 'mario.rossi@example.it' } });
    expect(checkAccessibilityReport({ body: '   ' })).toEqual({
      ok: false,
      reason: 'body_missing',
    });
    expect(checkAccessibilityReport({ body: 'x'.repeat(4001) })).toEqual({
      ok: false,
      reason: 'body_too_long',
    });
    expect(checkAccessibilityReport({ body: 'Testo', contactEmail: 'no' })).toEqual({
      ok: false,
      reason: 'email_invalid',
    });
    expect(checkAccessibilityReport({ body: 'Testo', honeypot: 'http://spam' })).toEqual({
      ok: false,
      reason: 'looks_automated',
    });
  });
});

describe('reports received by email, letter or phone (A11Y-16, hybrid)', () => {
  const now = new Date('2026-11-21T09:00:00Z');
  const base = { body: 'Il modulo delle uscite non si legge col lettore.', receivedVia: 'email' };

  it('dates the 30 days from the day the report came, never after now', () => {
    const past = checkRecordedReport({ ...base, receivedOn: '2026-11-10' }, now);
    expect(past).toMatchObject({ ok: true, value: { receivedVia: 'email' } });
    if (past.ok) {
      expect(past.value.receivedAt.toISOString()).toBe('2026-11-10T12:00:00.000Z');
      expect(accessibilityDaysLeft(past.value.receivedAt, now)).toBe(20);
    }
    const today = checkRecordedReport({ ...base, receivedOn: '2026-11-21' }, now);
    expect(today.ok && today.value.receivedAt).toEqual(now);
  });

  it('refuses a day to come, too old, not a day, or an unknown channel', () => {
    expect(checkRecordedReport({ ...base, receivedOn: '2026-11-22' }, now)).toEqual({
      ok: false,
      reason: 'received_on_future',
    });
    expect(checkRecordedReport({ ...base, receivedOn: '2025-01-01' }, now)).toEqual({
      ok: false,
      reason: 'received_on_too_old',
    });
    expect(checkRecordedReport({ ...base, receivedOn: '2026-02-30' }, now)).toEqual({
      ok: false,
      reason: 'received_on_invalid',
    });
    expect(
      checkRecordedReport({ ...base, receivedVia: 'register', receivedOn: '2026-11-20' }, now),
    ).toEqual({ ok: false, reason: 'channel_invalid' });
    expect(checkRecordedReport({ ...base, body: ' ', receivedOn: '2026-11-20' }, now)).toEqual({
      ok: false,
      reason: 'body_missing',
    });
  });
});
