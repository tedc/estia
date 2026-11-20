import { describe, expect, it } from 'vitest';
import { parseToolConfig } from './config';
import {
  type DocumentSpec,
  fileNameOf,
  loadFromBrowser,
  readDocument,
  saveToBrowser,
  serializeDocument,
  wrapDocument,
} from './document';
import { listDriveFiles, saveToDrive } from './google-drive';

// An invented tool: version 2 renamed `label` to `title`.
const spec: DocumentSpec<{ title: string }> = {
  tool: 'timetable',
  version: 2,
  empty: () => ({ title: '' }),
  parse: (d) =>
    d && typeof d === 'object' && typeof (d as { title?: unknown }).title === 'string'
      ? { title: (d as { title: string }).title }
      : null,
  migrate: (d, from) => (from === 1 ? { title: (d as { label: string }).label } : d),
};

describe('files of a tool', () => {
  it('saves JSON with the tool and the version, and opens it again', () => {
    const doc = wrapDocument(spec, { title: 'Orario 2026/27' }, new Date('2026-11-20T10:00:00Z'));
    const text = serializeDocument(doc);
    expect(JSON.parse(text)).toEqual({
      format: 'estia-tool',
      tool: 'timetable',
      version: 2,
      savedAt: '2026-11-20T10:00:00.000Z',
      data: { title: 'Orario 2026/27' },
    });
    expect(readDocument(spec, text)).toEqual({ ok: true, migrated: false, document: doc });
  });

  it('opens an older version migrated, refuses a newer one and another tool', () => {
    const old = JSON.stringify({
      format: 'estia-tool',
      tool: 'timetable',
      version: 1,
      data: { label: 'A' },
    });
    expect(readDocument(spec, old)).toMatchObject({
      ok: true,
      migrated: true,
      document: { data: { title: 'A' } },
    });
    const newer = JSON.stringify({ format: 'estia-tool', tool: 'timetable', version: 3, data: {} });
    expect(readDocument(spec, newer)).toMatchObject({ ok: false, reason: 'newer_version' });
    const other = JSON.stringify({
      format: 'estia-tool',
      tool: 'substitutions',
      version: 1,
      data: {},
    });
    expect(readDocument(spec, other)).toMatchObject({ ok: false, reason: 'other_tool' });
    expect(readDocument(spec, 'not json')).toMatchObject({ ok: false, reason: 'not_json' });
    expect(readDocument(spec, '{"a":1}')).toMatchObject({ ok: false, reason: 'not_a_tool_file' });
    const broken = JSON.stringify({
      format: 'estia-tool',
      tool: 'timetable',
      version: 2,
      data: { title: 3 },
    });
    expect(readDocument(spec, broken)).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('keeps a copy in the browser, and survives a browser that refuses', () => {
    const map = new Map<string, string>();
    const storage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
    };
    expect(saveToBrowser(storage, wrapDocument(spec, { title: 'B' }))).toBe(true);
    expect(loadFromBrowser(storage, spec)).toMatchObject({
      ok: true,
      document: { data: { title: 'B' } },
    });
    const full = {
      ...storage,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };
    expect(saveToBrowser(full, wrapDocument(spec, { title: 'C' }))).toBe(false);
  });

  it('names a file after the work and the day', () => {
    expect(fileNameOf('timetable', 'Orario è definitivo!', new Date('2026-11-20T10:00:00Z'))).toBe(
      'orario-e-definitivo-2026-11-20.json',
    );
    expect(fileNameOf('timetable', '', new Date('2026-11-20T10:00:00Z'))).toBe(
      'timetable-2026-11-20.json',
    );
  });
});

describe('configuration of a deployment', () => {
  it('works alone without a register nor Google', () => {
    expect(parseToolConfig({})).toEqual({ register: null, googleClientId: null, basePath: '' });
  });

  it('takes the register and the Google client id of the deployment', () => {
    expect(
      parseToolConfig({
        registerApiUrl: 'https://api.registro.example.it/',
        registerWebUrl: 'https://registro.example.it',
        registerClientId: 'apc_ABC123',
        googleClientId: '123-abc.apps.googleusercontent.com',
        basePath: '/estia-orario',
      }),
    ).toEqual({
      register: {
        apiUrl: 'https://api.registro.example.it',
        webUrl: 'https://registro.example.it',
        clientId: 'apc_ABC123',
      },
      googleClientId: '123-abc.apps.googleusercontent.com',
      basePath: '/estia-orario',
    });
  });

  it('stops the build on a wrong value, with every error together', () => {
    expect(() =>
      parseToolConfig({ registerApiUrl: 'ftp://x', googleClientId: 'abc', basePath: 'x/' }),
    ).toThrow(/registerApiUrl[\s\S]*googleClientId[\s\S]*basePath/);
    expect(() => parseToolConfig({ registerApiUrl: 'https://api.example.it' })).toThrow(
      /needs all three/,
    );
  });
});

describe('Google Drive (drive.file)', () => {
  const token = { accessToken: 'ya29.test', expiresAt: Date.now() + 60_000 };

  it('creates a tagged file, then saves again into the same file', async () => {
    const calls: { url: string; method: string; body: string }[] = [];
    const fetcher = (async (url: string, init: RequestInit) => {
      calls.push({ url, method: String(init.method), body: String(init.body) });
      return new Response(
        JSON.stringify({ id: 'f1', name: 'a.json', modifiedTime: '2026-11-20T10:00:00Z' }),
      );
    }) as unknown as typeof fetch;
    await saveToDrive(token, { tool: 'timetable', name: 'a.json', content: '{}' }, fetcher);
    await saveToDrive(
      token,
      { tool: 'timetable', name: 'a.json', content: '{}', fileId: 'f1' },
      fetcher,
    );
    expect(calls[0]?.method).toBe('POST');
    expect(calls[0]?.body).toContain('"appProperties":{"estiaTool":"timetable"}');
    expect(calls[1]?.method).toBe('PATCH');
    expect(calls[1]?.url).toContain('/upload/drive/v3/files/f1?uploadType=multipart');
  });

  it('lists only the files of the tool, and says when Google wants a new sign-in', async () => {
    let asked = '';
    const fetcher = (async (url: string) => {
      asked = decodeURIComponent(url);
      return new Response(JSON.stringify({ files: [] }));
    }) as unknown as typeof fetch;
    await listDriveFiles(token, 'timetable', fetcher);
    expect(asked).toContain("appProperties has { key='estiaTool' and value='timetable' }");
    const expired = (async () => new Response('', { status: 401 })) as unknown as typeof fetch;
    await expect(listDriveFiles(token, 'timetable', expired)).rejects.toThrow(/entra di nuovo/);
  });
});
