import {
  type ArgumentsHost,
  BadRequestException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { TooManyRequestsException } from '../exceptions';
import { ApiExceptionFilter } from './api-exception.filter';

describe('ApiExceptionFilter', () => {
  const filter = new ApiExceptionFilter();
  let res: {
    locals: Record<string, unknown>;
    headersSent: boolean;
    status: jest.Mock;
    setHeader: jest.Mock;
    json: jest.Mock<unknown, [Record<string, unknown>]>;
    end: jest.Mock;
  };
  let logError: jest.SpyInstance;

  const host = () =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ method: 'GET', path: '/papers/1' }),
        getResponse: () => res,
      }),
    }) as unknown as ArgumentsHost;
  const body = () => res.json.mock.calls[0]?.[0] ?? {};

  beforeEach(() => {
    res = {
      locals: { requestId: 'req-1' },
      headersSent: false,
      status: jest.fn().mockReturnThis(),
      setHeader: jest.fn().mockReturnThis(),
      json: jest.fn<unknown, [Record<string, unknown>]>().mockReturnThis(),
      end: jest.fn(),
    };
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });
  afterEach(() => logError.mockRestore());

  it('answers an unexpected error with a generic 500 and logs the details once', () => {
    const error = new Error(
      'Invalid `prisma.paper.findFirst()` invocation: relation "public.paper" does not exist',
    );
    error.stack = `${error.message}\n    at PapersService.find (/app/apps/api/src/papers/papers.service.ts:42:7)`;

    filter.catch(error, host());

    expect(res.status).toHaveBeenCalledWith(500);
    expect(body()).toEqual({
      statusCode: 500,
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Something went wrong on our side. Please try again.',
      requestId: 'req-1',
    });
    const sent = JSON.stringify(body());
    for (const secret of ['prisma', 'relation', '/app/', '.ts', 'at ']) {
      expect(sent).not.toContain(secret);
    }
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith(
      'GET /papers/1 failed [req-1]',
      error.stack,
    );
  });

  it('treats a thrown non-Error the same way', () => {
    filter.catch('boom', host());
    expect(res.status).toHaveBeenCalledWith(500);
    expect(body()).not.toHaveProperty('stack');
  });

  it('keeps the status and message of an exception we threw, without logging it', () => {
    filter.catch(new NotFoundException('Paper not found'), host());

    expect(res.status).toHaveBeenCalledWith(404);
    expect(body()).toEqual({
      statusCode: 404,
      code: 'NOT_FOUND',
      message: 'Paper not found',
      requestId: 'req-1',
    });
    expect(logError).not.toHaveBeenCalled();
  });

  it('passes field errors through, and only their field and message', () => {
    filter.catch(
      new BadRequestException({
        message: 'Validation failed',
        errors: [{ field: 'email', message: 'Invalid email', code: 'x' }],
        internal: 'never sent',
      }),
      host(),
    );

    expect(body()).toEqual({
      statusCode: 400,
      code: 'BAD_REQUEST',
      message: 'Validation failed',
      requestId: 'req-1',
      errors: [{ field: 'email', message: 'Invalid email' }],
    });
  });

  it('joins the message list of Nest’s own pipes', () => {
    filter.catch(new BadRequestException(['a is bad', 'b is bad']), host());
    expect(body()).toMatchObject({ message: 'a is bad; b is bad' });
  });

  it('answers a 429 with a Retry-After header and the seconds in the body', () => {
    filter.catch(new TooManyRequestsException('Slow down', 90), host());

    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '90');
    expect(body()).toEqual({
      statusCode: 429,
      code: 'TOO_MANY_REQUESTS',
      message: 'Slow down',
      requestId: 'req-1',
      retryAfterSeconds: 90,
    });
  });

  it('makes a request ID when the request failed before it had one', () => {
    res.locals = {};
    filter.catch(new NotFoundException(), host());
    expect(body().requestId).toEqual(expect.any(String));
    expect(res.setHeader).toHaveBeenCalledWith(
      'X-Request-Id',
      body().requestId,
    );
  });

  it.each([
    [413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.'],
    [
      415,
      'UNSUPPORTED_MEDIA_TYPE',
      'The request body has an unsupported content type or charset.',
    ],
  ])(
    'keeps the %s of a body parser error, with our own message',
    (status, code, message) => {
      const error = Object.assign(new Error('raw parser text'), {
        status,
        expose: true,
      });
      filter.catch(error, host());
      expect(res.status).toHaveBeenCalledWith(status);
      expect(body()).toEqual({
        statusCode: status,
        code,
        message,
        requestId: 'req-1',
      });
      expect(logError).not.toHaveBeenCalled();
    },
  );

  it('treats an error with a status but not marked expose as a 500', () => {
    filter.catch(Object.assign(new Error('x'), { status: 413 }), host());
    expect(res.status).toHaveBeenCalledWith(500);
  });

  it('only ends a response whose headers were already sent', () => {
    res.headersSent = true;
    filter.catch(new Error('stream broke'), host());
    expect(res.status).not.toHaveBeenCalled();
    expect(res.end).toHaveBeenCalled();
  });
});
