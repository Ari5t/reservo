import { STATUS_CODES } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { CorrelationRequest } from '@reservo/observability';
import type { Response } from 'express';

export const PROBLEM_JSON = 'application/problem+json';

/** RFC 9457 problem details as the gateway returns them. */
export interface Problem {
  type: string;
  title: string;
  status: number;
  detail: string;
  requestId: string;
  errors?: unknown[];
}

const GENERIC_5XX = 'The service could not complete the request.';

export function problem(
  status: number,
  detail: string,
  requestId: string,
  errors?: unknown[],
): Problem {
  return {
    type: 'about:blank',
    title: STATUS_CODES[status] ?? 'Error',
    status,
    // 5xx never carries internal details.
    detail: status >= 500 ? GENERIC_5XX : detail,
    requestId,
    ...(errors && status < 500 ? { errors } : {}),
  };
}

/** An error the gateway answers with itself; `headers` go on the response (e.g. Retry-After). */
export class GatewayError extends HttpException {
  constructor(
    status: number,
    detail: string,
    readonly headers: Record<string, string> = {},
  ) {
    super(detail, status);
  }
}

/**
 * Converts an upstream error body to problem+json: problem+json passes through with the
 * request id, Nest-style `{ message, errors }` is mapped, anything else becomes generic.
 */
export function upstreamProblem(
  status: number,
  contentType: string | null,
  body: Buffer,
  requestId: string,
): Problem {
  const parsed = contentType?.includes('json') ? safeJson(body.toString('utf8')) : undefined;
  if (status >= 500 || !isObject(parsed)) {
    return problem(status, STATUS_CODES[status] ?? 'Error', requestId);
  }
  if (contentType?.startsWith(PROBLEM_JSON)) {
    return { ...(parsed as unknown as Problem), status, requestId };
  }
  const message = parsed.message;
  const detail = Array.isArray(message)
    ? message.join('; ')
    : typeof message === 'string'
      ? message
      : (STATUS_CODES[status] ?? 'Error');
  return problem(
    status,
    detail,
    requestId,
    Array.isArray(parsed.errors) ? parsed.errors : undefined,
  );
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Every error leaves the gateway as problem+json carrying the request id. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<CorrelationRequest>();
    const res = http.getResponse<Response>();
    const requestId = req.correlation?.requestId ?? String(res.getHeader('x-request-id') ?? '');

    let body: Problem;
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const detail =
        typeof response === 'string'
          ? response
          : String((response as { message?: unknown }).message ?? exception.message);
      body = problem(status, detail, requestId);
      if (exception instanceof GatewayError) {
        for (const [name, value] of Object.entries(exception.headers)) res.setHeader(name, value);
      }
    } else {
      // Log the class and message only: errors may carry request data.
      this.logger.error(
        `unhandled ${exception instanceof Error ? exception.name : typeof exception}: ${
          exception instanceof Error ? exception.message : ''
        }`,
      );
      body = problem(500, '', requestId);
    }
    if (res.headersSent) return;
    res.status(body.status).type(PROBLEM_JSON).send(JSON.stringify(body));
  }
}
