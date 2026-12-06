import type { ArgumentsHost } from '@nestjs/common';
import { TooManyRequestsException } from '../exceptions';
import { RetryAfterFilter } from './retry-after.filter';

describe('RetryAfterFilter', () => {
  it('answers 429 with a Retry-After header and the JSON body', () => {
    const res = {
      status: jest.fn().mockReturnThis(),
      setHeader: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    const host = {
      switchToHttp: () => ({ getResponse: () => res }),
    } as unknown as ArgumentsHost;

    new RetryAfterFilter().catch(
      new TooManyRequestsException('Slow down', 90),
      host,
    );

    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '90');
    expect(res.json).toHaveBeenCalledWith({
      statusCode: 429,
      message: 'Slow down',
      retryAfterSeconds: 90,
    });
  });
});
