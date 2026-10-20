import { HttpException, HttpStatus } from '@nestjs/common';

/** Errors with a stable `code` (public API) and an Italian `message` for people. */
export class ApiError extends HttpException {
  constructor(status: HttpStatus, code: string, message: string) {
    super({ error: { code, message } }, status);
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
