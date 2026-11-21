import { ApiErrorSchema } from '@registro/contracts';
import type { ZodType } from 'zod';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

/** The address of an API path, for a plain link (public files of the albo). */
export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

/** An API error with its stable code and the Italian message to show. */
export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface RequestOptions<T> {
  method?: 'GET' | 'POST';
  body?: unknown;
  /** Bytes of a file, sent as `application/octet-stream` (attachments). */
  file?: Blob;
  schoolId?: string | null;
  schema?: ZodType<T>;
}

/**
 * Calls the API with the session cookie. Responses are validated with the shared contracts when
 * a schema is given, so the page never renders data of an unexpected shape.
 */
export async function api<T = unknown>(path: string, options: RequestOptions<T> = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.file) headers['content-type'] = 'application/octet-stream';
  else if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.schoolId) headers['x-school-id'] = options.schoolId;

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? 'GET',
      // The public routes answer any site without credentials (`*`): a browser refuses them if
      // the request carries the session cookie.
      credentials: path.startsWith('/public/') ? 'omit' : 'include',
      headers,
      ...(options.file
        ? { body: options.file }
        : options.body === undefined
          ? {}
          : { body: JSON.stringify(options.body) }),
    });
  } catch {
    throw new ApiRequestError(
      0,
      'network_error',
      'Il registro non è raggiungibile. Controlla la connessione e riprova.',
    );
  }

  const text = await response.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    const parsed = ApiErrorSchema.safeParse(json);
    if (parsed.success && FINAL_STATUSES.includes(response.status))
      finalMessages.add(parsed.data.error.message);
    throw parsed.success
      ? new ApiRequestError(response.status, parsed.data.error.code, parsed.data.error.message)
      : new ApiRequestError(
          response.status,
          'unexpected_error',
          'Si è verificato un errore. Riprova tra poco.',
        );
  }
  if (!options.schema) return json as T;
  const parsed = options.schema.safeParse(json);
  if (!parsed.success)
    throw new ApiRequestError(500, 'unexpected_response', 'Risposta del registro non valida.');
  return parsed.data;
}

/** No permission, nothing there, signed out: trying again would not change the answer. */
const FINAL_STATUSES: readonly number[] = [401, 403, 404];
const finalMessages = new Set<string>();

/**
 * Whether this message came from a failure that trying again cannot change (a 403, a 404): the
 * pages keep only the message of an error, so «Riprova» is left out by it (A11Y-2).
 */
export function isFinalErrorMessage(message: string): boolean {
  return finalMessages.has(message);
}

/** The HTTP status of a failure, when the API gave one. */
export function statusOf(error: unknown): number | null {
  return error instanceof ApiRequestError && error.status > 0 ? error.status : null;
}

/** The message to show for any failure: the API's own, or a generic one. */
export function messageOf(error: unknown): string {
  if (error instanceof ApiRequestError || error instanceof Error) return error.message;
  return 'Operazione non riuscita.';
}

/**
 * Downloads a file the API serves (an attachment, a CSV) and hands it to the browser to save:
 * a plain link would not carry the school header.
 */
export async function download(path: string, filename: string, schoolId: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      credentials: 'include',
      headers: { 'x-school-id': schoolId },
    });
  } catch {
    throw new ApiRequestError(
      0,
      'network_error',
      'Il registro non è raggiungibile. Controlla la connessione e riprova.',
    );
  }
  if (!response.ok) {
    const parsed = ApiErrorSchema.safeParse(await response.json().catch(() => null));
    throw parsed.success
      ? new ApiRequestError(response.status, parsed.data.error.code, parsed.data.error.message)
      : new ApiRequestError(response.status, 'unexpected_error', 'File non disponibile.');
  }
  const url = URL.createObjectURL(await response.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The SHA-256 of a file, in hex: the fingerprint the protocol registers. */
export async function sha256Of(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
