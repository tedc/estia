import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Errors with a stable `code` (public API) and an Italian `message` for people. `extra` adds
 * documented fields of that code next to them (the conflicts of `drawer_version_conflict`).
 */
export class ApiError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string, extra?: Record<string, unknown>) {
    super({ error: { ...extra, code, message } }, status);
  }
}

export const badRequest = (code: string, message: string) =>
  new ApiError(HttpStatus.BAD_REQUEST, code, message);
export const forbidden = (code: string, message: string) =>
  new ApiError(HttpStatus.FORBIDDEN, code, message);
export const notFound = (code: string, message: string) =>
  new ApiError(HttpStatus.NOT_FOUND, code, message);
export const unprocessable = (code: string, message: string) =>
  new ApiError(HttpStatus.UNPROCESSABLE_ENTITY, code, message);
export const unauthorized = (code: string, message: string) =>
  new ApiError(HttpStatus.UNAUTHORIZED, code, message);
export const conflict = (code: string, message: string, extra?: Record<string, unknown>) =>
  new ApiError(HttpStatus.CONFLICT, code, message, extra);

/**
 * The class has no lessons that day because the school is closed (national holiday, closure of
 * the school, the plesso or the class): lessons, absences and activities are refused.
 */
export const SCHOOL_CLOSED = 'school_closed';
export const schoolClosed = (name: string | null) =>
  unprocessable(
    SCHOOL_CLOSED,
    name
      ? `La classe non ha lezione quel giorno (${name}).`
      : 'La classe non ha lezione quel giorno: la scuola è chiusa.',
  );
