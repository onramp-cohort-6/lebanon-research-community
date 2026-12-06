import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * 429 that carries how long the caller should wait. RetryAfterFilter turns
 * retryAfterSeconds into the standard Retry-After header.
 */
export class TooManyRequestsException extends HttpException {
  constructor(
    message: string,
    readonly retryAfterSeconds: number,
  ) {
    super(
      { statusCode: HttpStatus.TOO_MANY_REQUESTS, message, retryAfterSeconds },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
