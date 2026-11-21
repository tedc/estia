import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Inject,
  Optional,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { errorFields, JsonLogger } from './logger';
import { LOGGER } from './tokens';

interface ErrorBody {
  error: { code: string; message: string; requestId?: string };
}

// Postgres error codes the database uses to enforce rules (docs/rules/database.md).
const DATABASE_ERRORS: Record<string, { status: HttpStatus; code: string; message: string }> = {
  '23503': {
    status: HttpStatus.BAD_REQUEST,
    code: 'invalid_reference',
    message: 'Riferimento a un elemento inesistente o di un’altra scuola.',
  },
  // Says what to fix, not only that it failed (WCAG 3.3.3): clients that know the form say
  // which one («Esiste già una classe 3ª Z in questo anno»).
  '23505': {
    status: HttpStatus.CONFLICT,
    code: 'already_exists',
    message: 'Esiste già un elemento con gli stessi dati: cambia quello che lo distingue.',
  },
  // Exclusion constraints: two bookings of the same thing at the same time.
  '23P01': {
    status: HttpStatus.CONFLICT,
    code: 'overlaps',
    message: 'Si sovrappone a una prenotazione esistente.',
  },
  '23514': {
    status: HttpStatus.UNPROCESSABLE_ENTITY,
    code: 'rule_violated',
    message: 'L’operazione viola una regola del registro.',
  },
  '42501': {
    status: HttpStatus.FORBIDDEN,
    code: 'not_allowed',
    message: 'Operazione non consentita.',
  },
};

/**
 * One error shape for the whole API (`ApiErrorSchema`). Database rule violations become stable
 * codes; anything unexpected becomes a 500 with the request id and no internal details.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  constructor(@Optional() @Inject(LOGGER) private readonly logger: JsonLogger = new JsonLogger()) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const request = host.switchToHttp().getRequest<FastifyRequest>();
    const { status, body } = this.toResponse(exception, request.id);
    void reply.status(status).send(body);
  }

  private toResponse(exception: unknown, requestId: string): { status: number; body: ErrorBody } {
    if (exception instanceof HttpException) {
      return {
        status: exception.getStatus(),
        body: withRequestId(fromHttpException(exception), requestId),
      };
    }
    const database = databaseErrorOf(exception);
    if (database) {
      const known = DATABASE_ERRORS[database.code];
      if (known) {
        const message =
          database.code === '23514' && database.raised ? database.raised : known.message;
        return { status: known.status, body: { error: { code: known.code, message, requestId } } };
      }
    }
    // The class, code and frames of the error: its message can quote the data that broke it.
    this.logger.write('error', 'request failed', { requestId, ...errorFields(exception) });
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { error: { code: 'internal_error', message: 'Errore interno.', requestId } },
    };
  }
}

function fromHttpException(exception: HttpException): ErrorBody {
  const response = exception.getResponse();
  if (typeof response === 'object' && response !== null && 'error' in response) {
    const error = (response as { error: unknown }).error;
    if (typeof error === 'object' && error !== null && 'code' in error)
      return response as ErrorBody;
  }
  const known = HTTP_ERRORS[exception.getStatus()];
  if (known) return { error: known };
  return { error: { code: 'http_error', message: exception.message } };
}

/**
 * Errors raised by the HTTP layer before a controller runs (unknown route, body that is not JSON
 * or too large, unknown content type): a stable code and an Italian message, never Fastify's
 * English text, which can quote the request.
 */
const HTTP_ERRORS: Partial<Record<number, { code: string; message: string }>> = {
  [HttpStatus.BAD_REQUEST]: {
    code: 'invalid_body',
    message: 'Il corpo della richiesta non è valido.',
  },
  [HttpStatus.NOT_FOUND]: { code: 'not_found', message: 'Risorsa inesistente.' },
  [HttpStatus.METHOD_NOT_ALLOWED]: { code: 'method_not_allowed', message: 'Metodo non ammesso.' },
  [HttpStatus.PAYLOAD_TOO_LARGE]: {
    code: 'body_too_large',
    message: 'Il corpo della richiesta supera il limite.',
  },
  [HttpStatus.UNSUPPORTED_MEDIA_TYPE]: {
    code: 'unsupported_media_type',
    message: 'Tipo di contenuto non ammesso.',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    code: 'too_many_requests',
    message: 'Troppe richieste: riprova tra poco.',
  },
};

function withRequestId(body: ErrorBody, requestId: string): ErrorBody {
  return { error: { ...body.error, requestId } };
}

/** Drizzle wraps the driver error in `cause`; RAISE EXCEPTION messages are rule explanations. */
function databaseErrorOf(exception: unknown): { code: string; raised: string | null } | null {
  const cause = exception instanceof Error ? (exception.cause ?? exception) : null;
  if (!cause || typeof cause !== 'object' || !('code' in cause) || typeof cause.code !== 'string')
    return null;
  const isRaise = 'routine' in cause && cause.routine === 'exec_stmt_raise';
  const message = 'message' in cause && typeof cause.message === 'string' ? cause.message : null;
  return { code: cause.code, raised: isRaise ? message : null };
}
