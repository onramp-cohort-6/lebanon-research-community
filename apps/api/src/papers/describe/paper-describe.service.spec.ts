import type { Queue } from 'bullmq';
import type { ConfigService } from '@nestjs/config';
import type { AiService } from '../../ai/ai.service';
import type { PrismaService } from '../../database/prisma.service';
import { PaperDescribeService } from './paper-describe.service';

// When the AI is asked, and when it is not. What is saved is proved against
// real Postgres in test/papers.e2e-spec.ts.
describe('PaperDescribeService.describe', () => {
  const found = {
    title: 'Cedar rings',
    abstract: 'We count rings.',
    lookupStatus: 'FOUND',
    takeaway: null,
    _count: { subtopics: 0 },
  };
  const setup = (
    paper: object | null,
    { answer = '', model = 'gemini', env = 'production' } = {},
  ) => {
    const streamChat = jest.fn(async function* () {
      yield await Promise.resolve(answer);
    });
    const $transaction = jest.fn();
    const service = new PaperDescribeService(
      {
        paper: { findUnique: jest.fn().mockResolvedValue(paper) },
        subtopic: { findMany: jest.fn().mockResolvedValue([]) },
        $transaction,
      } as unknown as PrismaService,
      { chatModel: model, streamChat } as unknown as AiService,
      { get: () => env } as unknown as ConfigService,
      {} as Queue,
    );
    return { service, streamChat, $transaction };
  };

  it.each([
    ['gone', null],
    ['not found yet', { ...found, lookupStatus: 'PENDING' }],
    ['already with a takeaway', { ...found, takeaway: 'Known.' }],
    ['already tagged', { ...found, _count: { subtopics: 1 } }],
  ])('makes no AI call for a paper that is %s', async (_name, paper) => {
    const t = setup(paper);
    await expect(t.service.describe('p1', false)).resolves.toBe('SKIPPED');
    expect(t.streamChat).not.toHaveBeenCalled();
  });

  it('never writes the fake provider’s text into a real catalog', async () => {
    const t = setup(found, { model: 'fake', env: 'development' });
    await expect(t.service.describe('p1', false)).resolves.toContain(
      'no AI key',
    );
    expect(t.streamChat).not.toHaveBeenCalled();
  });

  it('throws on an answer it cannot use, and saves nothing', async () => {
    const t = setup(found, { answer: 'Sorry, no.' });
    await expect(t.service.describe('p1', false)).rejects.toThrow('not usable');
    expect(t.$transaction).not.toHaveBeenCalled();
  });
});
