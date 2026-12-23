import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

export const PROBLEM_JSON = 'application/problem+json';

/** An error with a stable, machine-readable problem `type` (RFC 9457) the frontend can match. */
export class ProblemException extends HttpException {
  constructor(status: number, type: string, detail: string) {
    super({ type, detail }, status);
  }
}

/** Every error leaves Auth as problem+json; 5xx never carries internal details. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    let status = 500;
    let type = 'about:blank';
    let detail = '';
    let errors: unknown;
    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') detail = body;
      else {
        const { type: t, detail: d, message, errors: e } = body as Record<string, unknown>;
        if (typeof t === 'string') type = t;
        detail = String(d ?? (Array.isArray(message) ? message.join('; ') : message) ?? '');
        errors = e;
      }
    } else {
      // A failed query's own message lists its parameters (emails, password hashes): log the
      // driver's cause instead.
      const error = exception instanceof Error ? exception : undefined;
      const cause = error?.cause instanceof Error ? error.cause : error;
      this.logger.error(`unhandled ${error?.name ?? typeof exception}: ${cause?.message ?? ''}`);
    }
    if (status >= 500) {
      detail = 'The service could not complete the request.';
      errors = undefined;
    }
    if (res.headersSent) return;
    res
      .status(status)
      .type(PROBLEM_JSON)
      .send(
        JSON.stringify({
          type,
          title: STATUS_CODES[status] ?? 'Error',
          status,
          detail,
          ...(Array.isArray(errors) ? { errors } : {}),
        }),
      );
  }
}
