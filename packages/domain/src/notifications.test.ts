import { describe, expect, it } from 'vitest';
import {
  CHOOSABLE_NOTIFICATION_KINDS,
  DEFAULT_PUSH_DETAIL,
  DEFAULT_PUSH_SERVICE_HOSTS,
  digestDate,
  effectiveMode,
  GENERIC_HEADLINE,
  isPushServiceEndpoint,
  preferenceMatrix,
  pushNotice,
  registerDefaultMode,
} from './notifications';

describe('effectiveMode and preferenceMatrix', () => {
  it('uses the choice of the person, else push at once and email in the digest', () => {
    const prefs = [
      { kind: 'grade' as const, channel: 'email' as const, mode: 'immediate' as const },
    ];
    expect(effectiveMode(prefs, 'grade', 'email')).toBe('immediate');
    expect(effectiveMode(prefs, 'absence', 'email')).toBe('digest');
    expect(effectiveMode(prefs, 'absence', 'push')).toBe('immediate');
    const matrix = preferenceMatrix(prefs);
    expect(matrix).toHaveLength(32);
    expect(matrix[0]).toEqual({ kind: 'grade', channel: 'email', mode: 'immediate' });
  });

  it('sends a substitution at once by email too, unless the person chose otherwise', () => {
    expect(effectiveMode([], 'substitution', 'email')).toBe('immediate');
    expect(
      effectiveMode(
        [{ kind: 'substitution', channel: 'email', mode: 'digest' }],
        'substitution',
        'email',
      ),
    ).toBe('digest');
    expect(preferenceMatrix([]).find((p) => p.kind === 'substitution')).toEqual({
      kind: 'substitution',
      channel: 'email',
      mode: 'immediate',
    });
  });

  it("uses the school's choice when the person has none, the register's when the school has none", () => {
    // A school that wants absences by email at once and grades never by push.
    const school = [
      { kind: 'absence' as const, channel: 'email' as const, mode: 'immediate' as const },
      { kind: 'grade' as const, channel: 'push' as const, mode: 'off' as const },
    ];
    expect(effectiveMode([], 'absence', 'email', school)).toBe('immediate');
    expect(effectiveMode([], 'grade', 'push', school)).toBe('off');
    expect(effectiveMode([], 'grade', 'email', school)).toBe('digest');
    expect(effectiveMode([], 'substitution', 'email', school)).toBe('immediate');
    // The person's choice wins over the school's.
    expect(
      effectiveMode(
        [{ kind: 'absence', channel: 'email', mode: 'digest' }],
        'absence',
        'email',
        school,
      ),
    ).toBe('digest');
    const matrix = preferenceMatrix([], school);
    expect(matrix).toHaveLength(32);
    expect(matrix).toContainEqual({ kind: 'absence', channel: 'email', mode: 'immediate' });
    expect(matrix.some((p) => p.kind === 'invitation')).toBe(false);
  });

  it('suggests push at once, email in the digest, a substitution at once on both', () => {
    expect(registerDefaultMode('grade', 'email')).toBe('digest');
    expect(registerDefaultMode('grade', 'push')).toBe('immediate');
    expect(registerDefaultMode('substitution', 'email')).toBe('immediate');
    expect(CHOOSABLE_NOTIFICATION_KINDS).not.toContain('invitation');
  });
});

describe('digestDate', () => {
  it('is today before the digest time, tomorrow after', () => {
    expect(digestDate('2026-10-21', '17:59', '18:00')).toBe('2026-10-21');
    expect(digestDate('2026-10-21', '18:00', '18:00')).toBe('2026-10-22');
    expect(digestDate('2026-12-31', '20:00', '18:00')).toBe('2027-01-01');
  });
});

describe('push notifications (NOT-3)', () => {
  it('says the kind of news, or only that there is one, as the school chose', () => {
    expect(pushNotice('kind', { kind: 'grade' })).toEqual({
      title: 'Registro',
      body: 'Un nuovo voto sul registro',
    });
    expect(pushNotice('generic', { kind: 'grade' }).body).toBe(GENERIC_HEADLINE);
    // A kind the worker does not know yet (a newer API): nothing but «there is news».
    expect(pushNotice('kind', { kind: 'future_kind' }).body).toBe(GENERIC_HEADLINE);
    expect(pushNotice('kind', { count: 3 }).body).toBe('Oggi ci sono 3 novità per te');
    expect(pushNotice('generic', { count: 1 }).body).toBe('Oggi c’è una novità per te');
    expect(DEFAULT_PUSH_DETAIL).toBe('kind');
  });

  it('posts only to the push services of the browsers', () => {
    const hosts = DEFAULT_PUSH_SERVICE_HOSTS;
    expect(isPushServiceEndpoint('https://fcm.googleapis.com/fcm/send/abc', hosts)).toBe(true);
    expect(
      isPushServiceEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc', hosts),
    ).toBe(true);
    expect(isPushServiceEndpoint('https://web.push.apple.com/QOabc', hosts)).toBe(true);
    expect(isPushServiceEndpoint('https://wns2-par02p.notify.windows.com/w/?token=x', hosts)).toBe(
      true,
    );
    expect(isPushServiceEndpoint('http://fcm.googleapis.com/fcm/send/abc', hosts)).toBe(false);
    expect(isPushServiceEndpoint('https://fcm.googleapis.com:8443/x', hosts)).toBe(false);
    expect(isPushServiceEndpoint('https://user:pw@fcm.googleapis.com/x', hosts)).toBe(false);
    expect(isPushServiceEndpoint('https://evilfcm.googleapis.com.example/x', hosts)).toBe(false);
    expect(isPushServiceEndpoint('https://192.168.1.10/x', hosts)).toBe(false);
    expect(isPushServiceEndpoint('not a url', hosts)).toBe(false);
  });
});
