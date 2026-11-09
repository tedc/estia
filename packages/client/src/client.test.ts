import { describe, expect, expectTypeOf, it } from 'vitest';
import { createClient, fillPath, queryString } from './client';

/** A tiny API in the shape of `src/paths.ts`. */
interface TestPaths {
  '/students/{id}': {
    get: {
      operationId: 'get';
      path: { id: string };
      query: { on?: string };
      body: never;
      response: { id: string; status: 'active' | (string & {}) };
    };
  };
  '/students': {
    post: {
      operationId: 'create';
      path: Record<string, never>;
      query: Record<string, never>;
      body: { givenName: string };
      response: unknown;
    };
  };
  '/attachments': {
    post: {
      operationId: 'upload';
      path: Record<string, never>;
      query: { filename: string };
      body: Blob | ArrayBuffer | Uint8Array;
      response: { id: string };
    };
  };
  '/health': {
    get: {
      operationId: 'health';
      path: Record<string, never>;
      query: Record<string, never>;
      body: never;
      response: { status: string };
    };
  };
}

interface Seen {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: RequestInit['body'];
}

function fakeFetch(answer: () => Response) {
  const seen: Seen[] = [];
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({
      url: String(url),
      method: String(init?.method),
      headers: init?.headers as Record<string, string>,
      body: init?.body,
    });
    return answer();
  };
  return { fetch: fetch as typeof globalThis.fetch, seen };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('createClient', () => {
  it('fills the path, the query and the school, and reads the JSON answer', async () => {
    const { fetch, seen } = fakeFetch(() => json(200, { id: 'stu_1', status: 'active' }));
    const client = createClient<TestPaths>({
      baseUrl: 'https://api.example.test/',
      schoolId: 'sch_1',
      fetch,
    });
    const result = await client.get('/students/{id}', {
      path: { id: 'stu 1' },
      query: { on: '2026-11-08' },
    });
    expect(seen[0]?.url).toBe('https://api.example.test/students/stu%201?on=2026-11-08');
    expect(seen[0]?.method).toBe('GET');
    expect(seen[0]?.headers['x-school-id']).toBe('sch_1');
    expect(result).toMatchObject({ ok: true, status: 200, data: { id: 'stu_1' } });
    if (result.ok) expectTypeOf(result.data.id).toEqualTypeOf<string>();
  });

  it('sends the body as JSON and the token as Bearer', async () => {
    const { fetch, seen } = fakeFetch(() => json(201, { id: 'stu_2' }));
    const client = createClient<TestPaths>({
      baseUrl: 'https://api.example.test',
      token: 't',
      fetch,
    });
    await client.post('/students', { body: { givenName: 'Giulia' } });
    expect(seen[0]?.headers.authorization).toBe('Bearer t');
    expect(seen[0]?.headers['content-type']).toBe('application/json');
    expect(seen[0]?.body).toBe('{"givenName":"Giulia"}');
  });

  it('sends a binary body as it is, as application/octet-stream', async () => {
    const { fetch, seen } = fakeFetch(() => json(200, { id: 'att_1' }));
    const client = createClient<TestPaths>({ baseUrl: 'https://api.example.test', fetch });
    const bytes = new Uint8Array([37, 80, 68, 70]);
    const result = await client.post('/attachments', {
      query: { filename: 'verbale.pdf' },
      body: bytes,
    });
    expect(seen[0]?.headers['content-type']).toBe('application/octet-stream');
    expect(seen[0]?.body).toBe(bytes);
    expect(result).toMatchObject({ ok: true, data: { id: 'att_1' } });

    await client.post('/attachments', {
      query: { filename: 'nota.txt' },
      body: new Blob(['ciao']),
      headers: { 'content-type': 'text/plain' },
    });
    expect(seen[1]?.headers['content-type']).toBe('text/plain');
    expect(seen[1]?.body).toBeInstanceOf(Blob);
    // @ts-expect-error an upload takes bytes, not JSON
    void (() => client.post('/attachments', { query: { filename: 'x' }, body: { a: 1 } }));
  });

  it('returns the stable error code of the API instead of throwing', async () => {
    const { fetch } = fakeFetch(() =>
      json(422, { error: { code: 'not_your_student', message: 'No', requestId: 'r1' } }),
    );
    const client = createClient<TestPaths>({ baseUrl: 'https://api.example.test', fetch });
    const result = await client.get('/health');
    expect(result).toMatchObject({
      ok: false,
      status: 422,
      error: { code: 'not_your_student', message: 'No', requestId: 'r1' },
    });
  });

  it('reports an answer that is not the API error body by its status', async () => {
    const { fetch } = fakeFetch(() => new Response('Bad gateway', { status: 502 }));
    const client = createClient<TestPaths>({ baseUrl: 'https://api.example.test', fetch });
    const result = await client.get('/health');
    expect(result).toMatchObject({
      ok: false,
      error: { code: 'http_502', message: 'Bad gateway' },
    });
  });

  it('asks for what each route needs, at compile time', () => {
    const client = createClient<TestPaths>({ baseUrl: 'https://api.example.test' });
    // @ts-expect-error the path parameter is required
    void (() => client.get('/students/{id}'));
    // @ts-expect-error the body is required
    void (() => client.post('/students'));
    // @ts-expect-error not a route of the API
    void (() => client.get('/nowhere'));
    void (() => client.get('/health'));
  });
});

describe('fillPath and queryString', () => {
  it('refuses a missing path value', () => {
    expect(() => fillPath('/students/{id}', {})).toThrow('missing path parameter "id"');
  });

  it('leaves out empty values and repeats arrays', () => {
    expect(queryString({ a: undefined, b: 1, c: ['x', 'y'], d: false })).toBe(
      '?b=1&c=x&c=y&d=false',
    );
    expect(queryString({})).toBe('');
  });
});
