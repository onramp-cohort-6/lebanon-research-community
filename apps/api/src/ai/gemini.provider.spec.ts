import { ApiError, type GoogleGenAI } from '@google/genai';
import { EMBEDDING_DIMENSIONS } from './ai.constants';
import { AiProviderError, type ChatEvent } from './ai-provider';
import { FakeAiProvider } from './fake.provider';
import { GeminiAiProvider } from './gemini.provider';

// A stand-in for Google's client: these tests never reach the network.
function geminiWith(models: {
  embedContent?: jest.Mock;
  generateContentStream?: jest.Mock;
}) {
  const client = { models } as unknown as Pick<GoogleGenAI, 'models'>;
  return new GeminiAiProvider('test-key', client);
}

const vectorOf = (n: number) => ({
  values: Array.from({ length: EMBEDDING_DIMENSIONS }, () => n),
});
const texts = (count: number) =>
  Array.from({ length: count }, (_, i) => `text ${i}`.padEnd(8, '.')); // 2 tokens each

async function* chunks(...items: object[]) {
  for (const item of items) yield await Promise.resolve(item);
}

async function events(stream: AsyncIterable<ChatEvent>) {
  const seen: ChatEvent[] = [];
  for await (const event of stream) seen.push(event);
  return seen;
}

const request = {
  system: 'Be brief.',
  messages: [{ role: 'user' as const, text: 'Hi' }],
};

describe('GeminiAiProvider.embed', () => {
  it('sends 150 texts as two requests (100, then 50) and returns unit vectors', async () => {
    const embedContent = jest.fn(({ contents }: { contents: string[] }) =>
      Promise.resolve({ embeddings: contents.map(() => vectorOf(3)) }),
    );
    const vectors = await geminiWith({ embedContent }).embed(
      texts(150),
      'query',
    );

    expect(embedContent).toHaveBeenCalledTimes(2);
    const calls = embedContent.mock.calls.map(([arg]) => arg);
    expect(calls[0]?.contents).toHaveLength(100);
    expect(calls[1]?.contents).toHaveLength(50);
    expect(calls[0]).toMatchObject({
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
        taskType: 'RETRIEVAL_QUERY',
      },
    });
    expect(vectors.vectors).toHaveLength(150);
    expect(Math.hypot(...(vectors.vectors[0] ?? []))).toBeCloseTo(1, 6);
    expect(vectors.usage).toEqual({ inputTokens: 300, outputTokens: 0 });
  });

  it('keeps the usage of the batch that succeeded when a later one is rate limited', async () => {
    const embedContent = jest
      .fn()
      .mockResolvedValueOnce({ embeddings: texts(100).map(() => vectorOf(1)) })
      .mockRejectedValueOnce(new ApiError({ message: 'quota', status: 429 }));

    const failure = await geminiWith({ embedContent })
      .embed(texts(101), 'document')
      .catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(AiProviderError);
    expect(failure).toMatchObject({
      status: 'RATE_LIMITED',
      partialUsage: { inputTokens: 200, outputTokens: 0 },
    });
  });

  it('reports zero usage when the first request fails', async () => {
    const embedContent = jest
      .fn()
      .mockRejectedValue(new ApiError({ message: 'down', status: 500 }));
    await expect(
      geminiWith({ embedContent }).embed(texts(3), 'document'),
    ).rejects.toMatchObject({
      status: 'ERROR',
      partialUsage: { inputTokens: 0, outputTokens: 0 },
    });
  });

  it('fails on the wrong number of vectors, keeping the usage of every answered batch', async () => {
    const embedContent = jest
      .fn()
      .mockResolvedValueOnce({ embeddings: texts(100).map(() => vectorOf(1)) })
      .mockResolvedValueOnce({ embeddings: [] });
    const failure = geminiWith({ embedContent }).embed(texts(101), 'document');
    await expect(failure).rejects.toThrow('returned 100 vectors for 101 texts');
    await expect(failure).rejects.toMatchObject({
      status: 'ERROR',
      partialUsage: { inputTokens: 202, outputTokens: 0 },
    });
  });
});

describe('GeminiAiProvider.streamChat', () => {
  it('streams the text, then the usage, with thinking counted as output', async () => {
    const generateContentStream = jest.fn().mockResolvedValue(
      chunks(
        { text: 'Hello ' },
        {
          text: 'there',
          candidates: [{ finishReason: 'STOP' }],
          usageMetadata: {
            promptTokenCount: 12,
            candidatesTokenCount: 3,
            thoughtsTokenCount: 5,
          },
        },
      ),
    );

    expect(
      await events(geminiWith({ generateContentStream }).streamChat(request)),
    ).toEqual([
      { type: 'text', text: 'Hello ' },
      { type: 'text', text: 'there' },
      {
        type: 'done',
        usage: { inputTokens: 12, outputTokens: 8 },
        complete: true,
      },
    ]);
  });

  it('passes the output cap and the temperature to Gemini', async () => {
    const generateContentStream = jest
      .fn()
      .mockResolvedValue(
        chunks({ text: 'ok', candidates: [{ finishReason: 'STOP' }] }),
      );
    await events(
      geminiWith({ generateContentStream }).streamChat({
        ...request,
        maxOutputTokens: 100,
        temperature: 0.2,
      }),
    );
    expect(generateContentStream).toHaveBeenCalledWith(
      expect.objectContaining({
        config: expect.objectContaining({
          maxOutputTokens: 100,
          temperature: 0.2,
        }) as unknown,
      }),
    );
  });

  it.each([
    ['STOP', true],
    ['MAX_TOKENS', false],
    ['RECITATION', false],
    [undefined, false], // no finish reason at all
  ])('reports complete for finish reason %s: %s', async (reason, complete) => {
    const generateContentStream = jest.fn().mockResolvedValue(
      chunks(
        { text: 'Hello ' },
        { text: 'there', candidates: reason ? [{ finishReason: reason }] : [] },
        { candidates: [{ content: {} }] }, // a later chunk with no reason keeps the last one
      ),
    );
    const seen = await events(
      geminiWith({ generateContentStream }).streamChat(request),
    );
    expect(seen.at(-1)).toMatchObject({ type: 'done', complete });
  });

  it.each(['SAFETY', 'PROHIBITED_CONTENT', 'SPII', 'BLOCKLIST'])(
    'treats finish reason %s as REFUSED',
    async (finishReason) => {
      const generateContentStream = jest
        .fn()
        .mockResolvedValue(chunks({ candidates: [{ finishReason }] }));
      await expect(
        events(geminiWith({ generateContentStream }).streamChat(request)),
      ).rejects.toMatchObject({ status: 'REFUSED' });
    },
  );

  it('treats a blocked prompt as REFUSED', async () => {
    const generateContentStream = jest
      .fn()
      .mockResolvedValue(chunks({ promptFeedback: { blockReason: 'OTHER' } }));
    await expect(
      events(geminiWith({ generateContentStream }).streamChat(request)),
    ).rejects.toMatchObject({ status: 'REFUSED' });
  });

  it('sorts a 429 before the first piece into RATE_LIMITED', async () => {
    const generateContentStream = jest
      .fn()
      .mockRejectedValue(new ApiError({ message: 'quota', status: 429 }));
    await expect(
      events(geminiWith({ generateContentStream }).streamChat(request)),
    ).rejects.toMatchObject({ status: 'RATE_LIMITED' });
  });
});

describe('FakeAiProvider', () => {
  const fake = new FakeAiProvider();

  it('gives each text a unit vector of 1,536 numbers, the same for the same text', async () => {
    const { vectors } = await fake.embed(['a', 'a', 'b']);
    expect(vectors[0]).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(Math.hypot(...(vectors[0] ?? []))).toBeCloseTo(1, 6);
    expect(vectors[0]).toEqual(vectors[1]);
    expect(vectors[0]).not.toEqual(vectors[2]);
  });

  it('streams an answer in pieces and ends with the usage', async () => {
    const seen = await events(fake.streamChat(request));
    expect(seen.filter((e) => e.type === 'text').length).toBeGreaterThan(1);
    expect(seen.at(-1)).toMatchObject({ type: 'done' });
  });
});
