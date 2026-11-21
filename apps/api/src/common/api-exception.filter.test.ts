import type { ArgumentsHost } from '@nestjs/common';
import { ApiErrorSchema } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { forbidden } from './api-errors';
import { ApiExceptionFilter } from './api-exception.filter';
import { JsonLogger } from './logger';

/** The filter alone: what reaches the client for errors no route test can provoke. */
function respond(exception: unknown) {
  const sent: { status?: number; body?: unknown } = {};
  const reply = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    send(body: unknown) {
      sent.body = body;
      return this;
    },
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => reply, getRequest: () => ({ id: 'req-test' }) }),
  } as unknown as ArgumentsHost;
  const lines: string[] = [];
  const filter = new ApiExceptionFilter(new JsonLogger('debug', (line) => lines.push(line)));
  filter.catch(exception, host);
  return { ...sent, log: lines.join('\n') };
}

describe('ApiExceptionFilter', () => {
  it('turns an unexpected error into a 500 without internal details', () => {
    const sent = respond(new Error('connection to 10.0.0.5 refused for mario.rossi@example.test'));
    expect(sent.status).toBe(500);
    expect(ApiErrorSchema.parse(sent.body)).toEqual({
      error: { code: 'internal_error', message: 'Errore interno.', requestId: 'req-test' },
    });
    // Logged with its request id and class, never with its message.
    expect(JSON.parse(sent.log)).toMatchObject({
      level: 'error',
      requestId: 'req-test',
      error: 'Error',
    });
    expect(sent.log).not.toContain('mario.rossi');
  });

  it('keeps the stable code of an API error and adds the request id', () => {
    const sent = respond(forbidden('role_required', 'No.'));
    expect(sent.status).toBe(403);
    expect(sent.body).toEqual({
      error: { code: 'role_required', message: 'No.', requestId: 'req-test' },
    });
  });

  it('maps a database rule violation to a stable code', () => {
    const cause = Object.assign(new Error('duplicate key'), { code: '23505' });
    const sent = respond(new Error('Failed query', { cause }));
    expect(sent.status).toBe(409);
    expect(ApiErrorSchema.parse(sent.body).error.code).toBe('already_exists');
    // Not a bare «Esiste già.»: the message says what to change (WCAG 3.3.3, A11Y-8).
    expect(ApiErrorSchema.parse(sent.body).error.message).toMatch(/^Esiste già .+: cambia /);
  });
});
