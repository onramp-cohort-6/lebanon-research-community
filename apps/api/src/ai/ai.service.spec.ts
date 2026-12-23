import { Test } from '@nestjs/testing';
import { PrismaService } from '../database/prisma.service';
import {
  AI_PROVIDER,
  CHAT_MODEL,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
} from './ai.constants';
import {
  AiProviderError,
  type AiProvider,
  type ChatEvent,
} from './ai-provider';
import { AiService, costInMicros, type AiCallContext } from './ai.service';
import { FakeAiProvider } from './fake.provider';

const context: AiCallContext = {
  feature: 'LIBRARY_QUESTION',
  promptVersion: 'ask-v1',
  userId: 'user-1',
  workspaceId: 'workspace-1',
};
const request = {
  system: 'Answer only from the passages.',
  messages: [{ role: 'user' as const, text: 'What does chapter 2 claim?' }],
};

// The scoped helpers run their callback on a client with the same mocks, so a
// test sees every ai_run write whichever scope it went through
function scopedPrisma(
  aiRun: { create: jest.Mock; count?: jest.Mock },
  membership: { count: jest.Mock } = { count: jest.fn().mockResolvedValue(1) },
) {
  return {
    aiRun,
    forWorkspace: jest.fn(
      (_workspaceId: string, _userId: string, work: (tx: unknown) => unknown) =>
        work({ aiRun, membership }),
    ),
    forUser: jest.fn((_userId: string, work: (tx: unknown) => unknown) =>
      work({ aiRun }),
    ),
  };
}

async function* cutShortAnswer(): AsyncGenerator<ChatEvent> {
  await Promise.resolve();
  yield { type: 'text', text: 'Half an' };
  yield {
    type: 'done',
    usage: { inputTokens: 40, outputTokens: 7 },
    complete: false,
  };
}

describe('AiService', () => {
  let create: jest.Mock;
  let prismaMock: Pick<
    ReturnType<typeof scopedPrisma>,
    'forWorkspace' | 'forUser'
  >;
  let userFound: jest.Mock;
  let workspaceFound: jest.Mock;
  let workspaceLimit: jest.Mock;
  let usedThisMonth: jest.Mock;
  let memberRows: jest.Mock;

  async function serviceWith(provider: AiProvider) {
    create = jest.fn().mockResolvedValue({});
    userFound = jest.fn().mockResolvedValue({ id: 'user-1' });
    workspaceFound = jest.fn().mockResolvedValue({ id: 'workspace-1' });
    workspaceLimit = jest.fn().mockResolvedValue({ aiMonthlyLimit: 1000 });
    usedThisMonth = jest.fn().mockResolvedValue(0);
    memberRows = jest.fn().mockResolvedValue(1);
    const prismaStub = {
      ...scopedPrisma({ create, count: usedThisMonth }, { count: memberRows }),
      user: { findFirst: userFound },
      workspace: { findFirst: workspaceFound, findUnique: workspaceLimit },
    };
    prismaMock = prismaStub;
    const moduleRef = await Test.createTestingModule({
      providers: [
        AiService,
        { provide: AI_PROVIDER, useValue: provider },
        { provide: PrismaService, useValue: prismaStub },
      ],
    }).compile();
    return moduleRef.get(AiService);
  }

  const rows = () =>
    create.mock.calls.map(
      ([arg]) => (arg as { data: Record<string, unknown> }).data,
    );

  async function collect(stream: AsyncIterable<string>) {
    let text = '';
    for await (const piece of stream) text += piece;
    return text;
  }

  it('embeds with the fake: one vector of 1,536 numbers per text, one ai_run row', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    const vectors = await ai.embed(
      context,
      ['first chunk', 'second chunk'],
      'document',
    );

    expect(vectors).toHaveLength(2);
    expect(vectors[0]).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(rows()).toEqual([
      expect.objectContaining({
        feature: 'LIBRARY_QUESTION',
        promptVersion: 'ask-v1',
        userId: 'user-1',
        workspaceId: 'workspace-1',
        model: `fake:${EMBEDDING_MODEL}`,
        costMicros: 0n,
        status: 'OK',
        outputTokens: 0,
      }),
    ]);
  });

  it('gives the same text the same vector, so search tests repeat', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    const [a, b] = await ai.embed(context, ['same', 'same'], 'query');
    expect(a).toEqual(b);
  });

  it('streams an answer in pieces and writes one row at the end, after the last piece', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    const pieces: string[] = [];
    for await (const piece of ai.streamChat(context, request)) {
      pieces.push(piece);
      expect(create).not.toHaveBeenCalled();
    }

    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.join('')).toContain('What does chapter 2 claim?');
    expect(rows()).toEqual([
      expect.objectContaining({
        model: `fake:${CHAT_MODEL}`,
        status: 'OK',
        costMicros: 0n,
      }),
    ]);
  });

  it('records an answer the caller cannot use as ERROR, its tokens still counted', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    const seen: string[] = [];
    const answer = await collect(
      ai.streamChat(context, request, {
        usable: (text) => {
          seen.push(text);
          return false;
        },
      }),
    );

    expect(seen).toEqual([answer]); // judged once, on the whole answer
    expect(rows()).toEqual([expect.objectContaining({ status: 'ERROR' })]);
    // Billed all the same: the provider wrote the answer
    expect(
      (rows()[0] as { outputTokens: number }).outputTokens,
    ).toBeGreaterThan(0);
  });

  it('with requireComplete, throws on an unfinished answer and records ERROR with the real usage', async () => {
    const ai = await serviceWith({
      name: 'gemini',
      embed: jest.fn(),
      streamChat: () => cutShortAnswer(),
    });
    await expect(
      collect(ai.streamChat(context, request, { requireComplete: true })),
    ).rejects.toThrow('The answer stopped before the end.');
    expect(rows()).toEqual([
      expect.objectContaining({
        status: 'ERROR',
        inputTokens: 40,
        outputTokens: 7,
      }),
    ]);
  });

  it('without requireComplete, an unfinished answer is unchanged: OK', async () => {
    const ai = await serviceWith({
      name: 'gemini',
      embed: jest.fn(),
      streamChat: () => cutShortAnswer(),
    });
    expect(await collect(ai.streamChat(context, request))).toBe('Half an');
    expect(rows()).toEqual([expect.objectContaining({ status: 'OK' })]);
  });

  it("caches answers under the fake provider's own model name", async () => {
    expect((await serviceWith(new FakeAiProvider())).chatModel).toBe('fake');
    expect(
      (
        await serviceWith({
          name: 'gemini',
          embed: jest.fn(),
          streamChat: () => cutShortAnswer(),
        })
      ).chatModel,
    ).toBe(CHAT_MODEL);
  });

  it('keeps OK when the caller can use the answer', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    await collect(ai.streamChat(context, request, { usable: () => true }));
    expect(rows()).toEqual([expect.objectContaining({ status: 'OK' })]);
  });

  it('never stores the prompt or the answer in ai_run', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    const answer = await collect(ai.streamChat(context, request));
    await ai.embed(context, ['a private draft paragraph'], 'document');

    const stored = JSON.stringify(rows(), (_k, v: unknown) =>
      typeof v === 'bigint' ? v.toString() : v,
    );
    for (const secret of [
      request.system,
      'What does chapter 2 claim?',
      answer,
      'a private draft paragraph',
    ]) {
      expect(stored).not.toContain(secret);
    }
  });

  it('records RATE_LIMITED and rethrows when the provider answers 429', async () => {
    const limited = new AiProviderError(
      'RATE_LIMITED',
      'Gemini embed: HTTP 429',
    );
    const ai = await serviceWith({
      name: 'gemini',
      embed: () => Promise.reject(limited),
      streamChat: () => (async function* () {})(),
    });

    await expect(ai.embed(context, ['text'], 'query')).rejects.toBe(limited);
    expect(rows()).toEqual([
      expect.objectContaining({
        status: 'RATE_LIMITED',
        inputTokens: 0,
        costMicros: 0n,
      }),
    ]);
  });

  it('records REFUSED when the provider blocks the answer mid-stream', async () => {
    const ai = await serviceWith({
      name: 'gemini',
      embed: () => Promise.reject(new Error('unused')),
      streamChat: async function* (): AsyncIterable<ChatEvent> {
        yield await Promise.resolve<ChatEvent>({
          type: 'text',
          text: 'Partial',
        });
        throw new AiProviderError(
          'REFUSED',
          'Gemini stopped the answer: SAFETY',
        );
      },
    });

    await expect(collect(ai.streamChat(context, request))).rejects.toThrow(
      'SAFETY',
    );
    expect(rows()).toEqual([expect.objectContaining({ status: 'REFUSED' })]);
  });

  it('still writes the row when the reader stops early', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    for await (const piece of ai.streamChat(context, request)) {
      expect(piece).toBeTruthy();
      break;
    }
    expect(rows()).toEqual([expect.objectContaining({ status: 'OK' })]);
  });

  it('records the batches that succeeded before an embedding job failed', async () => {
    const limited = new AiProviderError('RATE_LIMITED', 'HTTP 429', undefined, {
      inputTokens: 200,
      outputTokens: 0,
    });
    const ai = await serviceWith({
      name: 'gemini',
      embed: () => Promise.reject(limited),
      streamChat: () => (async function* () {})(),
    });

    await expect(ai.embed(context, ['text'], 'document')).rejects.toBe(limited);
    // 200 x 0.15 = 30 micro-USD
    expect(rows()).toEqual([
      expect.objectContaining({
        status: 'RATE_LIMITED',
        inputTokens: 200,
        costMicros: 30n,
        model: EMBEDDING_MODEL,
      }),
    ]);
  });

  it('records zero cost when the answer is refused before any text', async () => {
    const ai = await serviceWith({
      name: 'gemini',
      embed: () => Promise.reject(new Error('unused')),
      // eslint-disable-next-line require-yield
      streamChat: async function* (): AsyncIterable<ChatEvent> {
        await Promise.resolve();
        throw new AiProviderError('RATE_LIMITED', 'Gemini chat: HTTP 429');
      },
    });

    await expect(collect(ai.streamChat(context, request))).rejects.toThrow(
      '429',
    );
    expect(rows()).toEqual([
      expect.objectContaining({
        status: 'RATE_LIMITED',
        inputTokens: 0,
        outputTokens: 0,
        costMicros: 0n,
      }),
    ]);
  });

  it('records the row with no user and no workspace when the user was deleted mid-call', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    create.mockRejectedValueOnce(
      Object.assign(new Error('foreign key'), { code: 'P2003' }),
    );
    userFound.mockResolvedValueOnce(null);

    await ai.embed(context, ['text'], 'query');

    // No member is left to act for the workspace (task-26), so it is dropped
    expect(rows()).toHaveLength(2);
    expect(rows()[1]).toMatchObject({ userId: null, workspaceId: null });
    expect(prismaMock.forUser).not.toHaveBeenCalled();
  });

  it('keeps the user on the row, written for them, when only the workspace was deleted mid-call', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    create.mockRejectedValueOnce(
      Object.assign(new Error('foreign key'), { code: 'P2003' }),
    );
    workspaceFound.mockResolvedValueOnce(null);

    await ai.embed(context, ['text'], 'query');

    expect(rows()[1]).toMatchObject({ userId: 'user-1', workspaceId: null });
    expect(prismaMock.forUser).toHaveBeenCalledWith(
      'user-1',
      expect.any(Function),
    );
  });

  it('keeps the user on the row, without the workspace, when they left the club mid-call', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    create.mockRejectedValueOnce(
      new Error(
        'new row violates row-level security policy for table "ai_run"',
      ),
    );

    await ai.embed(context, ['text'], 'query');

    expect(rows()[1]).toMatchObject({ userId: 'user-1', workspaceId: null });
    expect(prismaMock.forUser).toHaveBeenCalledWith(
      'user-1',
      expect.any(Function),
    );
  });

  it('keeps the row unattributed when the user goes between the check and the retry', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    const fkError = () =>
      Object.assign(new Error('foreign key'), { code: 'P2003' });
    create.mockRejectedValueOnce(fkError()).mockRejectedValueOnce(fkError());
    workspaceFound.mockResolvedValueOnce(null);

    await ai.embed(context, ['text'], 'query');

    expect(rows()).toHaveLength(3);
    expect(rows()[2]).toMatchObject({ userId: null, workspaceId: null });
  });

  it('refuses a club call by someone who has left the club, before the model is called', async () => {
    const provider = new FakeAiProvider();
    const ai = await serviceWith(provider);
    memberRows.mockResolvedValue(0);
    const before = FakeAiProvider.chatRequests.length;

    await expect(collect(ai.streamChat(context, request))).rejects.toThrow(
      'You are no longer a member of this club.',
    );
    await expect(ai.embed(context, ['text'], 'query')).rejects.toThrow(
      'You are no longer a member of this club.',
    );
    expect(FakeAiProvider.chatRequests.length).toBe(before);
    expect(rows()).toEqual([]); // a refused call is not metered
  });

  it('writes a club call in the scope of the workspace and the user', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    await ai.embed(context, ['text'], 'query');
    expect(prismaMock.forWorkspace).toHaveBeenCalledWith(
      'workspace-1',
      'user-1',
      expect.any(Function),
    );
  });

  it('writes a call outside a workspace for its user, and a system call as it is', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    await ai.embed({ ...context, workspaceId: null }, ['text'], 'query');
    expect(prismaMock.forUser).toHaveBeenCalledTimes(1);

    await ai.embed(
      { ...context, workspaceId: null, userId: null },
      ['text'],
      'query',
    );
    expect(prismaMock.forUser).toHaveBeenCalledTimes(1);
    expect(rows()).toHaveLength(2);
  });

  it('refuses a call in a workspace with no user, before anything else', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    const noUser = { ...context, userId: null };
    const message =
      'An AI call inside a workspace needs the user it acts for (task-26).';

    await expect(ai.embed(noUser, ['text'], 'query')).rejects.toThrow(message);
    await expect(collect(ai.streamChat(noUser, request))).rejects.toThrow(
      message,
    );
    expect(workspaceLimit).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('returns the answer even when the ai_run write fails', async () => {
    const ai = await serviceWith(new FakeAiProvider());
    create.mockRejectedValueOnce(new Error('database down'));
    await expect(ai.embed(context, ['text'], 'query')).resolves.toHaveLength(1);
  });
});

describe('AiService monthly limit', () => {
  async function serviceWith(used: number, limit = 3) {
    const create = jest.fn().mockResolvedValue({});
    const count = jest.fn().mockResolvedValue(used);
    const provider = new FakeAiProvider();
    const embed = jest.spyOn(provider, 'embed');
    const moduleRef = await Test.createTestingModule({
      providers: [
        AiService,
        { provide: AI_PROVIDER, useValue: provider },
        {
          provide: PrismaService,
          useValue: {
            ...scopedPrisma({ create, count }),
            workspace: {
              findUnique: jest
                .fn()
                .mockResolvedValue({ aiMonthlyLimit: limit }),
            },
          },
        },
      ],
    }).compile();
    return { ai: moduleRef.get(AiService), create, count, embed };
  }

  it("counts only this month's successful calls of the workspace", async () => {
    const { ai, count } = await serviceWith(0);
    await ai.embed(context, ['text'], 'query');
    const where = (
      count.mock.calls[0] as [{ where: Record<string, unknown> }]
    )[0].where;
    expect(where).toMatchObject({ workspaceId: 'workspace-1', status: 'OK' });
    const since = (where.createdAt as { gte: Date }).gte;
    expect(since.getUTCDate()).toBe(1);
    expect(since.getUTCHours()).toBe(0);
  });

  it('refuses with 429 at the limit, without calling the model or writing a row', async () => {
    const { ai, create, embed } = await serviceWith(3);
    await expect(ai.embed(context, ['text'], 'query')).rejects.toMatchObject({
      status: 429,
    });
    await expect(
      (async () => {
        for await (const piece of ai.streamChat(context, request)) {
          void piece;
        }
      })(),
    ).rejects.toMatchObject({ status: 429 });
    expect(embed).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('has no monthly limit outside a workspace (scheduled jobs)', async () => {
    const { ai, count } = await serviceWith(99);
    await ai.embed({ ...context, workspaceId: null }, ['text'], 'query');
    expect(count).not.toHaveBeenCalled();
  });
});

describe('costInMicros', () => {
  it('prices Flash-Lite at $0.30 in and $2.50 out per million tokens', () => {
    // 1,000 x 0.30 + 2,000 x 2.50 = 300 + 5,000 = 5,300 micro-USD
    expect(
      costInMicros(CHAT_MODEL, { inputTokens: 1000, outputTokens: 2000 }),
    ).toBe(5300n);
  });

  it('prices the embedding model at $0.15 per million input tokens', () => {
    // 1,000,000 x 0.15 = 150,000 micro-USD = $0.15
    expect(
      costInMicros(EMBEDDING_MODEL, {
        inputTokens: 1_000_000,
        outputTokens: 0,
      }),
    ).toBe(150_000n);
  });

  it('costs nothing for a model with no price', () => {
    expect(costInMicros('unknown', { inputTokens: 10, outputTokens: 10 })).toBe(
      0n,
    );
  });
});
