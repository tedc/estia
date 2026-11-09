import type { Paths } from './paths';

/** The shape every generated operation has (`src/paths.ts`). */
export interface Operation {
  operationId: string;
  path: object;
  query: object;
  body: unknown;
  response: unknown;
}

export type Method = 'get' | 'put' | 'post' | 'delete' | 'patch';

/** The paths that answer a method, e.g. `PathsWith<'post'>`. */
export type PathsWith<M extends Method, P = Paths> = {
  [K in keyof P]: P[K] extends Record<M, Operation> ? K : never;
}[keyof P];

export type OperationOf<M extends Method, K extends PathsWith<M, P>, P = Paths> =
  P[K] extends Record<M, infer O extends Operation> ? O : never;

/** What a call sends: required parts are required, the rest may be left out. */
export type CallInit<O extends Operation> = (Record<string, never> extends O['path']
  ? { path?: O['path'] }
  : { path: O['path'] }) &
  (Record<string, never> extends O['query'] ? { query?: O['query'] } : { query: O['query'] }) &
  ([O['body']] extends [never]
    ? { body?: never }
    : undefined extends O['body']
      ? { body?: O['body'] }
      : { body: O['body'] }) & {
    /** More headers for this call only. */
    headers?: Record<string, string>;
    signal?: AbortSignal;
    /** How to read the answer; by default from its `content-type`. */
    parseAs?: 'json' | 'text' | 'arrayBuffer';
  };

type Arguments<O extends Operation> =
  Record<string, never> extends CallInit<O> ? [init?: CallInit<O>] : [init: CallInit<O>];

/** The error body of the API (`ApiErrorSchema` in `packages/contracts`): `code` is stable. */
export interface ApiError {
  code: string;
  message: string;
  requestId?: string;
}

export type ApiResult<T> =
  | { ok: true; status: number; data: T; response: Response }
  | { ok: false; status: number; error: ApiError; response: Response };

export interface ClientOptions {
  /** Where the API answers, e.g. `https://api.registro.example.it`. */
  baseUrl: string;
  /** The school the calls act in (`x-school-id`), for people in more than one school. */
  schoolId?: string;
  /** An access token of a connected tool (PRV-2), sent as `Authorization: Bearer`. */
  token?: string;
  /** Headers sent with every call. */
  headers?: Record<string, string>;
  /** The browser sends the session cookie only with `include` (the web app's own origin). */
  credentials?: 'include' | 'same-origin' | 'omit';
  /** Another `fetch`, e.g. one that goes to a test server. */
  fetch?: typeof fetch;
}

/**
 * A typed client of the Registro API: `client.get('/students/{id}', { path: { id } })`.
 * Never throws for an answer of the API: `ok` says whether it is data or an `ApiError`;
 * a network failure rejects as `fetch` does.
 */
export function createClient<P = Paths>(options: ClientOptions) {
  const call = async <O extends Operation>(
    method: Method,
    path: string,
    init: Partial<CallInit<O>> = {},
  ): Promise<ApiResult<O['response']>> => {
    const headers: Record<string, string> = { accept: 'application/json', ...options.headers };
    if (options.schoolId) headers['x-school-id'] = options.schoolId;
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    let body: RequestInit['body'] | undefined;
    if (isBinary(init.body)) {
      headers['content-type'] = 'application/octet-stream';
      body = init.body as RequestInit['body'];
    } else if (init.body !== undefined) {
      headers['content-type'] = 'application/json';
      body = JSON.stringify(init.body);
    }
    Object.assign(headers, init.headers);
    const url =
      options.baseUrl.replace(/\/+$/, '') +
      fillPath(path, (init.path ?? {}) as Record<string, unknown>) +
      queryString((init.query ?? {}) as Record<string, unknown>);
    const response = await (options.fetch ?? fetch)(url, {
      method: method.toUpperCase(),
      headers,
      ...(body === undefined ? {} : { body }),
      ...(options.credentials ? { credentials: options.credentials } : {}),
      ...(init.signal ? { signal: init.signal } : {}),
    });
    if (!response.ok) {
      return { ok: false, status: response.status, error: await readError(response), response };
    }
    return {
      ok: true,
      status: response.status,
      data: (await readBody(response, init.parseAs)) as O['response'],
      response,
    };
  };

  const verb =
    <M extends Method>(method: M) =>
    <K extends PathsWith<M, P>>(
      path: K,
      ...[init]: Arguments<OperationOf<M, K, P>>
    ): Promise<ApiResult<OperationOf<M, K, P>['response']>> =>
      call(method, path as string, init);

  return {
    get: verb('get'),
    post: verb('post'),
    put: verb('put'),
    patch: verb('patch'),
    delete: verb('delete'),
  };
}

export type Client = ReturnType<typeof createClient<Paths>>;

/** Bytes (a `Blob`, a `File`, an `ArrayBuffer`, a `Uint8Array`) go as they are, not as JSON. */
export function isBinary(value: unknown): value is Blob | ArrayBuffer | ArrayBufferView {
  return (
    (typeof Blob !== 'undefined' && value instanceof Blob) ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value)
  );
}

/** `/students/{id}` with `{ id: 'stu_…' }` → `/students/stu_…`; a missing value is an error. */
export function fillPath(path: string, values: Record<string, unknown>): string {
  return path.replace(/\{([^}]+)\}/g, (_, name: string) => {
    const value = values[name];
    if (value === undefined || value === null || value === '')
      throw new Error(`missing path parameter "${name}" for ${path}`);
    return encodeURIComponent(String(value));
  });
}

/** Leaves out undefined values; an array repeats the name, as the API reads it. */
export function queryString(values: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined || value === null) continue;
    for (const item of Array.isArray(value) ? value : [value]) search.append(name, String(item));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

async function readBody(response: Response, parseAs?: 'json' | 'text' | 'arrayBuffer') {
  if (response.status === 204) return undefined;
  const type = response.headers.get('content-type') ?? '';
  const how = parseAs ?? (/json/.test(type) ? 'json' : /^text\//.test(type) ? 'text' : undefined);
  if (how === 'arrayBuffer' || how === undefined) {
    const bytes = await response.arrayBuffer();
    return how === undefined && bytes.byteLength === 0 ? undefined : bytes;
  }
  const text = await response.text();
  if (how === 'text') return text;
  return text ? JSON.parse(text) : undefined;
}

async function readError(response: Response): Promise<ApiError> {
  const text = await response.text().catch(() => '');
  try {
    const body = JSON.parse(text) as { error?: Partial<ApiError> };
    if (body.error && typeof body.error.code === 'string') {
      return {
        code: body.error.code,
        message: typeof body.error.message === 'string' ? body.error.message : '',
        ...(typeof body.error.requestId === 'string' ? { requestId: body.error.requestId } : {}),
      };
    }
  } catch {
    // Not the API's error body (a proxy, a gateway): reported as it is below.
  }
  return { code: `http_${response.status}`, message: text.slice(0, 500) };
}
