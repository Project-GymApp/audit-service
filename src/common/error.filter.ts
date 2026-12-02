import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException } from '@nestjs/common';
import type { Response } from 'express';
import { currentContext } from '../observability/correlation';
import { Logger, errorCode } from '../observability/logging';

/**
 * 001's error shape for every response that is not a success. Nothing from the
 * request is echoed: only ApiError's fixed text, or a generic title per status,
 * reaches a response.
 */
const TYPE_BASE = 'https://virtue.app/errors/';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly slug: string,
    readonly title: string,
    readonly detail?: string,
    readonly fields: readonly string[] = [],
  ) {
    super(title);
  }

  static unauthorized(): ApiError {
    return new ApiError(401, 'unauthorized', 'Authentication required');
  }

  static forbidden(): ApiError {
    return new ApiError(403, 'forbidden', 'Permission required');
  }

  static badRequest(fields: readonly string[]): ApiError {
    return new ApiError(400, 'bad-request', 'Malformed request', undefined, fields);
  }
}

const GENERIC: Record<number, [string, string]> = {
  400: ['bad-request', 'Malformed request'],
  401: ['unauthorized', 'Authentication required'],
  403: ['forbidden', 'Permission required'],
  404: ['not-found', 'Not found'],
  405: ['method-not-allowed', 'Method not allowed'],
};

@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('http');

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    let status = 500;
    let slug = 'internal';
    let title = 'Unexpected error';
    let detail: string | undefined;
    let fields: readonly string[] = [];

    if (exception instanceof ApiError) {
      ({ status, slug, title, detail, fields } = exception);
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      [slug, title] = GENERIC[status] ?? ['error', 'Request failed'];
    } else {
      this.log.error('unhandled error', { detail: errorCode(exception) });
    }

    res.status(status).type('application/problem+json').json({
      type: TYPE_BASE + slug,
      title,
      status,
      ...(detail ? { detail } : {}),
      ...(fields.length ? { fields } : {}),
      traceId: currentContext()?.traceId,
    });
  }
}
