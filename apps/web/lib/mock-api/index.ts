/**
 * In-browser stand-in for API endpoints that are not built yet. Enabled with
 * NEXT_PUBLIC_API_MOCKS=true. It mirrors the rules the real API must enforce
 * (404 for other workspaces, rating blocks, AI rate limit) so the UI states
 * can be exercised before the backend lands.
 */
import {
  aiModeSchema,
  askPaperRequestSchema,
  clubRatingCreateRequestSchema,
  joinRequestReviewRequestSchema,
  paperAddRequestSchema,
  type AskPaperResponse,
  type ClubDetailResponse,
  type ClubListResponse,
  type ConnectionAnswerRequest,
  type ConnectionStateResponse,
  type PaperReaderResponse,
  type PaperSummaryResponse,
  type ResearcherListResponse,
  type WorkspacePaperResponse,
} from '@repo/contracts';
import { ApiError } from '../api';
import * as db from './fixtures';
import { feedRoutes } from './feed-routes';
import { aiRoutes } from './ai-routes';
import { aiToolsRoutes } from './ai-tools-routes';

export const NOT_MOCKED = Symbol('not-mocked');

export type Handler = (ctx: {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
}) => unknown;

const AI_QUESTIONS_PER_HOUR = 20;
let questionsUsed = 3;
let nextId = 9000;

/** Applies `change` to a fake person, or leaves a real person to the API. */
function fakeConnection(
  id: string | undefined,
  change: (r: (typeof db.researchers)[number]) => void,
): ConnectionStateResponse | typeof NOT_MOCKED {
  const r = db.researchers.find((x) => x.id === id);
  if (!r) return NOT_MOCKED;
  change(r);
  return {
    connectionStatus: r.connectionStatus,
    connectionCount: r.connectionCount,
  };
}

function connect(r: (typeof db.researchers)[number]) {
  r.connectionStatus = 'CONNECTED';
  r.connectionRequestId = null;
  r.connectionCount += 1;
}

const notFoundInWorkspace = () =>
  new ApiError(404, 'This paper was not found in this workspace.');

// The library runs on the real API (task-17); the fixture clubs keep their
// fake papers so mock mode still shows a full library
const isFixtureWorkspace = (workspaceId: string | undefined) =>
  db.myWorkspaces.some((w) => w.id === workspaceId);

function requireMyWorkspace(workspaceId: string) {
  const workspace = db.myWorkspaces.find((w) => w.id === workspaceId);
  if (!workspace) throw new ApiError(404, 'Workspace not found.');
  return workspace;
}

function findPaper(workspaceId: string, paperId: string) {
  requireMyWorkspace(workspaceId);
  const paper = db.papers.find(
    (p) => p.id === paperId && p.workspace.id === workspaceId,
  );
  if (!paper) throw notFoundInWorkspace();
  return paper;
}

function findClub(slug: string) {
  const club = db.clubs.find((c) => c.slug === slug);
  if (!club) throw new ApiError(404, 'Club not found.');
  return club;
}

export function parse<T>(
  schema: {
    safeParse: (
      v: unknown,
    ) =>
      | { success: true; data: T }
      | { success: false; error: { issues: { message: string }[] } };
  },
  body: unknown,
): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new ApiError(
      400,
      result.error.issues[0]?.message ?? 'Invalid request.',
    );
  }
  return result.data;
}

const routes: [string, string, Handler][] = [
  ['GET', '/workspaces/mine', () => ({ workspaces: db.myWorkspaces })],

  [
    'GET',
    '/me/reading',
    () => {
      const list = db.papers
        .filter((p) => p.index.status === 'INDEXED')
        .slice(0, 4);
      return { papers: list, total: list.length };
    },
  ],

  [
    'GET',
    '/me/sessions',
    () => ({
      sessions: [...db.sessions].sort((a, b) =>
        String(a.startsAt).localeCompare(String(b.startsAt)),
      ),
    }),
  ],

  [
    'GET',
    '/researchers',
    ({ query }): ResearcherListResponse => {
      const q = query.get('q')?.toLowerCase().trim();
      const field = query.get('field');
      const location = query.get('location');
      const verifiedOnly = query.get('verifiedOnly') === 'true';
      const list = db.researchers.filter(
        (r) =>
          (!q ||
            [
              r.name,
              r.headline,
              r.primaryAffiliation?.shortName ?? '',
              ...r.fields,
            ].some((s) => s.toLowerCase().includes(q))) &&
          (!field || r.fields.includes(field)) &&
          (!location || (location === 'ABROAD') === r.isAbroad) &&
          (!verifiedOnly || r.verifiedAchievementCount > 0),
      );
      return { researchers: list, total: list.length };
    },
  ],

  [
    'GET',
    '/researchers/:id',
    ({ params }) => {
      // The fake directory's people only; real people come from the real
      // API (task-11), which task-10 completes before this route goes
      return db.researchers.find((x) => x.id === params.id) ?? NOT_MOCKED;
    },
  ],

  // Connection actions on the fake directory's people stay fake too; real
  // people's ids go to the real API (task-11)
  [
    'POST',
    '/researchers/:id/connection',
    ({ params }) =>
      fakeConnection(params.id, (r) => {
        if (r.connectionStatus === 'PENDING_RECEIVED') connect(r);
        else if (r.connectionStatus === 'NONE')
          r.connectionStatus = 'PENDING_SENT';
        else throw new ApiError(409, 'You already sent a request.');
      }),
  ],
  [
    'POST',
    '/researchers/:id/connection/:answer',
    ({ params, body }) =>
      fakeConnection(params.id, (r) => {
        const { requestId } = body as Partial<ConnectionAnswerRequest>;
        if (r.connectionStatus !== 'PENDING_RECEIVED')
          throw new ApiError(404, 'No request from this person.');
        if (requestId !== r.connectionRequestId)
          throw new ApiError(409, 'This person sent a newer request.');
        if (params.answer === 'accept') connect(r);
        else {
          r.connectionStatus = 'NONE';
          r.connectionRequestId = null;
        }
      }),
  ],
  [
    'DELETE',
    '/researchers/:id/connection',
    ({ params }) =>
      fakeConnection(params.id, (r) => {
        if (r.connectionStatus !== 'PENDING_SENT')
          throw new ApiError(404, 'No request to withdraw.');
        r.connectionStatus = 'NONE';
      }),
  ],

  [
    'GET',
    '/clubs',
    ({ query }): ClubListResponse => {
      const q = query.get('q')?.toLowerCase().trim();
      const subtopic = query.get('subtopic');
      const joinPolicy = query.get('joinPolicy');
      const sort = query.get('sort') ?? 'score';
      const limit = Number(query.get('limit') ?? 20);
      const list = db.clubs
        .filter(
          (c) =>
            (!q || `${c.name} ${c.description}`.toLowerCase().includes(q)) &&
            (!subtopic || c.subtopics.includes(subtopic)) &&
            (!joinPolicy || c.joinPolicy === joinPolicy),
        )
        .sort((a, b) =>
          sort === 'members'
            ? b.memberCount - a.memberCount
            : b.score - a.score,
        );
      return {
        clubs: list.slice(0, limit),
        total: list.length,
        platformAverage: db.PLATFORM_AVERAGE,
      };
    },
  ],

  ['GET', '/clubs/:slug', ({ params }) => findClub(params.slug ?? '')],

  [
    'POST',
    '/clubs/:slug/join',
    ({ params }): ClubDetailResponse => {
      const club = findClub(params.slug ?? '');
      if (club.myRole) throw new ApiError(409, 'You are already a member.');
      if (club.joinPolicy === 'INVITE_ONLY')
        throw new ApiError(403, 'This workspace is invite-only.');
      if (club.joinPolicy === 'APPROVAL_REQUIRED') {
        if (club.hasPendingJoinRequest)
          throw new ApiError(409, 'You already have a pending request.');
        club.hasPendingJoinRequest = true;
        return club;
      }
      club.myRole = 'MEMBER';
      club.memberCount += 1;
      club.rateBlockedReason = null;
      db.myWorkspaces.push({
        id: club.id,
        slug: club.slug,
        name: club.name,
        kind: club.kind,
        role: 'MEMBER',
      });
      db.members[club.id] ??= { members: [], joinRequests: [] };
      return club;
    },
  ],

  [
    'PUT',
    '/clubs/:slug/rating',
    ({ params, body }): ClubDetailResponse => {
      const club = findClub(params.slug ?? '');
      if (club.rateBlockedReason === 'NOT_MEMBER')
        throw new ApiError(403, 'Only members can rate this club.');
      if (club.rateBlockedReason === 'IS_ADMIN')
        throw new ApiError(403, 'Admins cannot rate their own club.');
      const { stars } = parse(clubRatingCreateRequestSchema, body);
      const sum =
        (club.ratingAverage ?? 0) * club.ratingCount -
        (club.myRating ?? 0) +
        stars;
      if (club.myRating === null) club.ratingCount += 1;
      club.ratingAverage = sum / club.ratingCount;
      club.myRating = stars;
      club.score = db.bayesianScore(club.ratingCount, club.ratingAverage);
      return club;
    },
  ],

  [
    'GET',
    '/workspaces/:wid/papers',
    ({ params }) => {
      if (!isFixtureWorkspace(params.wid)) return NOT_MOCKED;
      const list = db.papers.filter((p) => p.workspace.id === params.wid);
      return { papers: list, total: list.length };
    },
  ],

  [
    'POST',
    '/workspaces/:wid/papers',
    ({ params, body }): WorkspacePaperResponse | typeof NOT_MOCKED => {
      if (!isFixtureWorkspace(params.wid)) return NOT_MOCKED;
      const workspace = requireMyWorkspace(params.wid ?? '');
      if (workspace.role === 'MEMBER')
        throw new ApiError(403, 'Only moderators and admins can add papers.');
      const input = parse(paperAddRequestSchema, body);
      const paper: WorkspacePaperResponse = {
        id: db.id(nextId++),
        workspace: {
          id: workspace.id,
          slug: workspace.slug,
          name: workspace.name,
        },
        // A real API reads the title from the PDF while indexing
        title:
          input.source === 'PDF'
            ? 'Uploaded PDF (title is read while indexing)'
            : input.source === 'ARXIV'
              ? `arXiv:${input.identifier}`
              : `DOI ${input.identifier}`,
        authors: [],
        venue: null,
        year: null,
        doi: input.source === 'DOI' ? input.identifier : null,
        arxivId: input.source === 'ARXIV' ? input.identifier : null,
        isDraft: input.source === 'PDF',
        lookupStatus: input.source === 'PDF' ? null : 'PENDING',
        pdfUrl: null,
        index: {
          status: 'QUEUED',
          indexedChunks: 0,
          totalChunks: null,
          failureReason: null,
        },
        ratingAverage: null,
        noteCount: 0,
        collections: [],
        addedBy: { id: db.id(0), name: 'You' },
        addedAt: new Date().toISOString(),
      };
      db.papers.unshift(paper);
      return paper;
    },
  ],

  [
    'GET',
    '/workspaces/:wid/papers/:pid/text',
    ({ params }): PaperReaderResponse | typeof NOT_MOCKED => {
      if (!isFixtureWorkspace(params.wid)) return NOT_MOCKED;
      const paper = findPaper(params.wid ?? '', params.pid ?? '');
      const text =
        paper.id === db.id(301) ? db.attentionText : db.genericText(paper);
      return { paper, ...text };
    },
  ],

  [
    'GET',
    '/workspaces/:wid/papers/:pid/ai/:mode',
    ({ params }): PaperSummaryResponse => {
      const paper = findPaper(params.wid ?? '', params.pid ?? '');
      const mode = parse(aiModeSchema, params.mode);
      if (paper.index.status !== 'INDEXED') {
        throw new ApiError(409, 'AI help opens once the paper is indexed.');
      }
      const blocks =
        paper.id === db.id(301)
          ? db.attentionSummaries[mode]
          : [
              {
                heading: 'Overview',
                points: [
                  {
                    text: 'Demo data only includes AI output for “Attention Is All You Need”.',
                    citations: [{ sectionNumber: '1', paragraphId: 'g1' }],
                  },
                ],
              },
            ];
      return {
        mode,
        cached: mode !== 'GAPS',
        generatedAt: '2026-12-03T09:12:00.000Z',
        blocks,
      };
    },
  ],

  [
    'POST',
    '/workspaces/:wid/papers/:pid/ask',
    ({ params, body }): AskPaperResponse => {
      const paper = findPaper(params.wid ?? '', params.pid ?? '');
      parse(askPaperRequestSchema, body);
      const resetsAt = new Date(Date.now() + 42 * 60_000).toISOString();
      if (questionsUsed >= AI_QUESTIONS_PER_HOUR) {
        throw new ApiError(
          429,
          `You have used all ${AI_QUESTIONS_PER_HOUR} questions for this hour. You can ask again at ${new Date(resetsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Cached summaries still open.`,
        );
      }
      questionsUsed += 1;
      const answer =
        paper.id === db.id(301)
          ? [
              {
                text: 'The model weighs every other token when it builds each token’s representation, using scaled dot-product attention.',
                citations: [{ sectionNumber: '3.2', paragraphId: 'p3-2-1' }],
              },
              {
                text: 'Because those comparisons do not depend on order, all positions are processed in parallel, and distant tokens are only one step apart.',
                citations: [{ sectionNumber: '4', paragraphId: 'p4-1' }],
              },
              {
                text: 'Order information comes from positional encodings added to the embeddings.',
                citations: [{ sectionNumber: '3.5', paragraphId: 'p3-5-1' }],
              },
            ]
          : [
              {
                text: 'Demo answers are only available for “Attention Is All You Need”.',
                citations: [{ sectionNumber: '1', paragraphId: 'g1' }],
              },
            ];
      return {
        answer,
        remainingQuestions: AI_QUESTIONS_PER_HOUR - questionsUsed,
        resetsAt,
      };
    },
  ],

  [
    'POST',
    '/workspaces/:wid/papers/:pid/reindex',
    ({ params }) => {
      const paper = findPaper(params.wid ?? '', params.pid ?? '');
      paper.index = {
        status: 'QUEUED',
        indexedChunks: 0,
        totalChunks: null,
        failureReason: null,
      };
      return paper;
    },
  ],

  [
    'PATCH',
    '/workspaces/:wid/join-requests/:rid',
    ({ params, body }) => {
      const workspace = requireMyWorkspace(params.wid ?? '');
      if (workspace.role !== 'ADMIN')
        throw new ApiError(403, 'Only admins can review join requests.');
      const list = db.members[workspace.id];
      const request = list?.joinRequests.find((r) => r.id === params.rid);
      if (!list || !request) throw new ApiError(404, 'Join request not found.');
      const { decision } = parse(joinRequestReviewRequestSchema, body);
      list.joinRequests = list.joinRequests.filter((r) => r.id !== request.id);
      if (decision === 'APPROVE') {
        list.members.push({
          user: request.user,
          role: 'MEMBER',
          joinedAt: new Date().toISOString(),
        });
      }
      return list;
    },
  ],

  [
    'GET',
    '/workspaces/:wid/sessions',
    ({ params }) => {
      requireMyWorkspace(params.wid ?? '');
      return {
        sessions: db.sessions.filter((s) => s.workspace.id === params.wid),
      };
    },
  ],

  [
    'GET',
    '/workspaces/:wid/members',
    ({ params }) => {
      const workspace = requireMyWorkspace(params.wid ?? '');
      const list = db.members[workspace.id] ?? {
        members: [],
        joinRequests: [],
      };
      return workspace.role === 'ADMIN' ? list : { ...list, joinRequests: [] };
    },
  ],
];

function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/');
  const s = path.split('/');
  if (p.length !== s.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < p.length; i++) {
    const seg = p[i] ?? '';
    const val = s[i] ?? '';
    if (seg.startsWith(':')) params[seg.slice(1)] = decodeURIComponent(val);
    else if (seg !== val) return null;
  }
  return params;
}

export async function mockRequest(
  method: string,
  endpoint: string,
  body: unknown,
): Promise<unknown> {
  const url = new URL(endpoint, 'http://mock.local');
  for (const [m, pattern, handler] of [
    ...routes,
    ...feedRoutes,
    ...aiToolsRoutes, // before aiRoutes: /papers/:id/ai/terms must win over :mode
    ...aiRoutes,
  ]) {
    if (m !== method) continue;
    const params = match(pattern, url.pathname);
    if (!params) continue;
    // Reads answer at once so pages open instantly; writes keep a short
    // delay so their pending states stay visible.
    if (method !== 'GET') await new Promise((r) => setTimeout(r, 400));
    const out = handler({ params, query: url.searchParams, body });
    // A handler may pass a request it does not know to the real API
    if (out === NOT_MOCKED) return NOT_MOCKED;
    // Return copies so SWR sees new references after mutations
    return structuredClone(out);
  }
  return NOT_MOCKED;
}
