import { Test } from '@nestjs/testing';
import {
  HttpException,
  HttpStatus,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AiProviderError } from '../ai/ai-provider';
import { AiService } from '../ai/ai.service';
import { PrismaService } from '../database/prisma.service';
import { LibrarySearchService } from './library-search.service';

const scope = {
  workspaceId: 'workspace-1',
  userId: 'user-1',
  role: 'MEMBER' as const,
};

// The query itself (scope, ranking, cut-off) runs on a real database in
// test/library-search.e2e-spec.ts; here, what happens when the AI call fails
describe('LibrarySearchService', () => {
  const embed = jest.fn();
  const forWorkspace = jest.fn();
  let service: LibrarySearchService;

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        LibrarySearchService,
        { provide: AiService, useValue: { embed } },
        { provide: PrismaService, useValue: { forWorkspace } },
      ],
    }).compile();
    module.useLogger(false);
    service = module.get(LibrarySearchService);
  });

  it('meters the question to the member and the club, as a query', async () => {
    embed.mockResolvedValue([[0.1, 0.2]]);
    forWorkspace.mockResolvedValue({ nearest: [], papers: [] });

    await expect(service.search(scope, 'cedar growth')).resolves.toEqual({
      results: [],
    });

    expect(embed).toHaveBeenCalledWith(
      expect.objectContaining({
        feature: 'SEMANTIC_SEARCH',
        userId: 'user-1',
        workspaceId: 'workspace-1',
      }),
      ['cedar growth'],
      'query',
    );
  });

  it('answers 503 when the AI provider fails, without its details', async () => {
    embed.mockRejectedValue(
      new AiProviderError('ERROR', 'Gemini embed: HTTP 500 key=abc'),
    );

    const error: unknown = await service
      .search(scope, 'cedar growth')
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as Error).message).not.toContain('Gemini');
    expect(forWorkspace).not.toHaveBeenCalled();
  });

  it("passes on the club's monthly AI limit as it is", async () => {
    const limit = new HttpException(
      'This workspace used its 1000 AI calls for this month.',
      HttpStatus.TOO_MANY_REQUESTS,
    );
    embed.mockRejectedValue(limit);

    await expect(service.search(scope, 'cedar growth')).rejects.toBe(limit);
  });
});
