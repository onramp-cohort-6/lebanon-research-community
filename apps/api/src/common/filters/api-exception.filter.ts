import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiErrorResponse, FieldError } from '@repo/contracts';
import type { Request, Response } from 'express';
import { TooManyRequestsException } from '../exceptions';
import { requestIdOf } from '../request-id.middleware';

const GENERIC_MESSAGE = 'Something went wrong on our side. Please try again.';

/**
 * Every error the API answers goes through here, so each has the same shape
 * (`ApiErrorResponse` in contracts). An HttpException we threw keeps its
 * status and message. Anything else (a Prisma error, a bug) becomes a generic
 * 500: its message, stack, query or file path is only logged, once, with the
 * request ID, never sent. A 429 carries the Retry-After header.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const requestId = requestIdOf(res);

    const body =
      exception instanceof HttpException
        ? fromHttpException(exception, requestId)
        : (parserError(exception, requestId) ?? internalError(requestId));

    if (body.statusCode >= 500) {
      // The path without its query string: a query can hold a token
      const where = `${req.method} ${req.path}`;
      const detail =
        exception instanceof Error ? exception.stack : String(exception);
      this.logger.error(`${where} failed [${requestId}]`, detail);
    }

    if (res.headersSent) {
      // A stream had started (an SSE answer): the status can no longer change
      res.end();
      return;
    }
    if (exception instanceof TooManyRequestsException) {
      res.setHeader('Retry-After', String(exception.retryAfterSeconds));
    }
    res.status(body.statusCode).json(body);
  }
}

function fromHttpException(
  exception: HttpException,
  requestId: string,
): ApiErrorResponse {
  const statusCode = exception.getStatus();
  const response = exception.getResponse();
  const body: ApiErrorResponse = {
    statusCode,
    code: codeOf(statusCode),
    message: messageOf(response, exception.message),
    requestId,
  };
  if (typeof response === 'object' && response !== null) {
    const errors = (response as { errors?: unknown }).errors;
    // Rebuilt, so no other key of an error object reaches the caller
    if (isFieldErrors(errors)) {
      body.errors = errors.map(({ field, message }) => ({ field, message }));
    }
  }
  if (exception instanceof TooManyRequestsException) {
    body.retryAfterSeconds = exception.retryAfterSeconds;
  }
  return body;
}

function internalError(requestId: string): ApiErrorResponse {
  const statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
  return {
    statusCode,
    code: codeOf(statusCode),
    message: GENERIC_MESSAGE,
    requestId,
  };
}

/** Our messages for the request errors Express's body parser raises. */
const PARSER_MESSAGES: Record<number, string> = {
  400: 'The request body could not be read.',
  413: 'The request body is too large.',
  415: 'The request body has an unsupported content type or charset.',
};

/**
 * Express's body parser throws plain errors marked `expose: true` with a
 * 4xx `status` (an oversized body, an unknown charset). They are the
 * caller's to fix, so they keep their status, with our message rather
 * than the parser's.
 */
function parserError(
  exception: unknown,
  requestId: string,
): ApiErrorResponse | undefined {
  if (typeof exception !== 'object' || exception === null) return undefined;
  const { status, expose } = exception as {
    status?: unknown;
    expose?: unknown;
  };
  if (
    expose !== true ||
    typeof status !== 'number' ||
    status < 400 ||
    status > 499
  ) {
    return undefined;
  }
  return {
    statusCode: status,
    code: codeOf(status),
    message: PARSER_MESSAGES[status] ?? 'The request could not be processed.',
    requestId,
  };
}

/** 404 → NOT_FOUND, from Nest's HttpStatus names. */
function codeOf(status: number): string {
  return (HttpStatus as Record<number, string | undefined>)[status] ?? 'ERROR';
}

function messageOf(response: string | object, fallback: string): string {
  if (typeof response === 'string') return response;
  const message = (response as { message?: unknown }).message;
  if (typeof message === 'string') return message;
  // Nest's own pipes answer a list of messages
  if (Array.isArray(message) && message.every((m) => typeof m === 'string')) {
    return message.join('; ');
  }
  return fallback;
}

function isFieldErrors(value: unknown): value is FieldError[] {
  return (
    Array.isArray(value) &&
    value.every(
      (e: unknown) =>
        typeof e === 'object' &&
        e !== null &&
        typeof (e as FieldError).field === 'string' &&
        typeof (e as FieldError).message === 'string',
    )
  );
}
