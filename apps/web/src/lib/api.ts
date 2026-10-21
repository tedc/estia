import { ApiErrorSchema } from '@registro/contracts';
import type { ZodType } from 'zod';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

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
  schoolId?: string | null;
  schema?: ZodType<T>;
}

/**
 * Calls the API with the session cookie. Responses are validated with the shared contracts when
 * a schema is given, so the page never renders data of an unexpected shape.
 */
export async function api<T = unknown>(path: string, options: RequestOptions<T> = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.schoolId) headers['x-school-id'] = options.schoolId;

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? 'GET',
      credentials: 'include',
      headers,
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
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

/** The message to show for any failure: the API's own, or a generic one. */
export function messageOf(error: unknown): string {
  if (error instanceof ApiRequestError || error instanceof Error) return error.message;
  return 'Operazione non riuscita.';
}
