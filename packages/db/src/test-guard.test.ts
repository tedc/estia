import { describe, expect, it } from 'vitest';
import { assertTestDatabase } from './test-guard';

describe('assertTestDatabase', () => {
  it.each([
    'postgres://registro:x@localhost:5432/registro_test',
    'postgres://registro:x@127.0.0.1:5432/test_registro',
    'postgres://registro:x@postgres:5432/registro_test',
    'postgres://registro:x@[::1]:5432/registro_test',
  ])('accepts %s', (url) => {
    expect(() => assertTestDatabase(url)).not.toThrow();
  });

  it.each([
    ['postgres://registro:x@localhost:5432/registro', 'must contain "test"'],
    ['postgres://u:x@db.example.eu:5432/registro_test', 'local database'],
    ['postgres://u:x@ep-cool-123.eu-central-1.aws.neon.tech/registro_test', 'local database'],
    ['not a url', 'not a valid URL'],
  ])('refuses %s', (url, message) => {
    expect(() => assertTestDatabase(url)).toThrow(message);
  });
});
