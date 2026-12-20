import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { ZodValidationPipe } from './zod-validation.pipe';

describe('ZodValidationPipe', () => {
  const pipe = new ZodValidationPipe(
    z.object({
      email: z.email(),
      affiliations: z.array(z.object({ title: z.string().min(1) })),
    }),
  );
  const meta = { type: 'body' } as const;

  it('returns the parsed value', () => {
    const value = { email: 'a@b.co', affiliations: [] };
    expect(pipe.transform(value, meta)).toEqual(value);
  });

  it('answers 400 with one field and message per problem, nothing of Zod’s internals', () => {
    const error = (() => {
      try {
        pipe.transform({ email: 42, affiliations: [{ title: '' }] }, meta);
      } catch (e) {
        return e as BadRequestException;
      }
    })();

    expect(error).toBeInstanceOf(BadRequestException);
    const response = error?.getResponse() as {
      message: string;
      errors: { field: string; message: string }[];
    };
    expect(response.message).toBe('Validation failed');
    expect(response.errors.map((e) => e.field)).toEqual([
      'email',
      'affiliations.0.title',
    ]);
    for (const e of response.errors) {
      expect(Object.keys(e).sort()).toEqual(['field', 'message']);
    }
  });
});
