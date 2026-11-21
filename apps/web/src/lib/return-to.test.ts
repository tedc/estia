import { describe, expect, it } from 'vitest';
import { pickerPath, returnTo, signInPath } from './return-to';

const origin = 'https://registro.example.test';

describe('returnTo', () => {
  it('keeps a page of this site, with its query', () => {
    expect(returnTo('/collega?client_id=apc_1&state=x', origin)).toBe(
      '/collega?client_id=apc_1&state=x',
    );
  });

  it('refuses other sites and odd paths', () => {
    for (const raw of [
      '//evil.example',
      '/\\evil.example',
      'https://evil.example/',
      'javascript:alert(1)',
      '',
      null,
      '/accedi?dopo=/x',
    ])
      expect(returnTo(raw, origin)).toBe('/');
  });
});

describe('signInPath', () => {
  it('carries the current page, but not the home or the sign-in page', () => {
    expect(signInPath('/collega?state=x')).toBe('/accedi?dopo=%2Fcollega%3Fstate%3Dx');
    expect(signInPath('/')).toBe('/accedi');
    expect(signInPath('/accedi')).toBe('/accedi');
  });
});

describe('pickerPath', () => {
  it('carries the current page to the school picker, but not the home or the sign-in page', () => {
    expect(pickerPath('/organigramma?vista=1')).toBe('/?dopo=%2Forganigramma%3Fvista%3D1');
    expect(pickerPath('/')).toBe('/');
    expect(pickerPath('/accedi?dopo=%2Fx')).toBe('/');
  });
});
