import type { LoggerService } from '@nestjs/common';

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error', 'silent'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];
type Level = Exclude<LogLevel, 'silent'>;

/** Where log lines go: standard output in production (the platform collects it), a list in tests. */
export type LogSink = (line: string) => void;

const RANK: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };

/**
 * One JSON object per line, and never personal data (docs/rules/privacy-ai.md): no bodies, no
 * query strings, no emails or names. A request is logged by its route pattern
 * (`/students/:id/grades`), not by its URL; an unexpected error by its class and code, not by its
 * message, which can quote the data that broke a rule.
 */
export class JsonLogger implements LoggerService {
  constructor(
    private readonly level: LogLevel = 'info',
    private readonly sink: LogSink = (line) => process.stdout.write(`${line}\n`),
  ) {}

  write(level: Level, msg: string, fields: Record<string, unknown> = {}): void {
    if (RANK[level] < RANK[this.level]) return;
    this.sink(JSON.stringify({ time: new Date().toISOString(), level, msg, ...fields }));
  }

  // Nest's own messages (routes mapped, application started) are debug: noise in production.
  log(message: unknown, ...context: unknown[]): void {
    this.write('debug', String(message), contextOf(context));
  }

  debug(message: unknown, ...context: unknown[]): void {
    this.write('debug', String(message), contextOf(context));
  }

  verbose(message: unknown, ...context: unknown[]): void {
    this.write('debug', String(message), contextOf(context));
  }

  warn(message: unknown, ...context: unknown[]): void {
    this.write('warn', String(message), contextOf(context));
  }

  /** Nest passes the stack, then the context: the stack is kept without its first line. */
  error(message: unknown, ...rest: unknown[]): void {
    const [stack, context] = rest.length > 1 ? rest : [undefined, rest[0]];
    this.write('error', String(message), {
      ...contextOf([context]),
      ...(typeof stack === 'string' ? { stack: framesOf(stack) } : {}),
    });
  }
}

function contextOf(context: unknown[]): Record<string, unknown> {
  const last = context.at(-1);
  return typeof last === 'string' ? { context: last } : {};
}

/** The frames of a stack, without the message (its first line), which may hold data. */
export function framesOf(stack: string): string[] {
  return stack
    .split('\n')
    .filter((line) => line.trimStart().startsWith('at '))
    .map((line) => line.trim());
}

/** The fields of an unexpected error that help without telling its data: class, code, frames. */
export function errorFields(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { error: typeof error };
  const cause = error.cause;
  const code =
    (error as { code?: unknown }).code ??
    (typeof cause === 'object' && cause !== null ? (cause as { code?: unknown }).code : undefined);
  return {
    error: error.constructor.name,
    ...(typeof code === 'string' ? { code } : {}),
    ...(cause instanceof Error ? { cause: cause.constructor.name } : {}),
    stack: framesOf(error.stack ?? ''),
  };
}
