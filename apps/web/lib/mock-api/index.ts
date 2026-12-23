/**
 * In-browser stand-in for API endpoints that are not built yet. Enabled with
 * NEXT_PUBLIC_API_MOCKS=true. It mirrors the rules the real API must enforce
 * (404 for other workspaces, AI rate limit) so the UI states
 * can be exercised before the backend lands.
 */
import {
  type ConnectionAnswerRequest,
  type ConnectionStateResponse,
} from '@repo/contracts';
import { ApiError } from '../api';
import * as db from './fixtures';
import { feedRoutes } from './feed-routes';
import { aiRoutes } from './ai-routes';
import { aiToolsRoutes } from './ai-tools-routes';
import { syncMyWorkspaces } from './my-workspaces';

export const NOT_MOCKED = Symbol('not-mocked');

export type Handler = (ctx: {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
}) => unknown;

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

const isMine = (item: { workspace: { id: string } }) =>
  db.myWorkspaces.some((w) => w.id === item.workspace.id);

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
  [
    'GET',
    '/me/reading',
    () => {
      const list = db.papers
        .filter((p) => isMine(p) && p.index.status === 'INDEXED')
        .slice(0, 4);
      return { papers: list, total: list.length };
    },
  ],

  [
    'GET',
    '/researchers/:id',
    ({ params }) => {
      // The fake people that fake posts and AI suggestions still link to;
      // real people, and the directory itself, come from the real API (task-10)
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
    ({ params, query }) =>
      fakeConnection(params.id, (r) => {
        // Only what the call names, as the real API (task-66)
        if (query.get('target') === 'CONNECTION') {
          if (r.connectionStatus !== 'CONNECTED')
            throw new ApiError(404, 'You are not connected with this person.');
          r.connectionCount -= 1;
        } else if (r.connectionStatus !== 'PENDING_SENT') {
          throw new ApiError(404, 'No request to withdraw.');
        }
        r.connectionStatus = 'NONE';
      }),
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
    await syncMyWorkspaces(params.wid);
    const out = handler({ params, query: url.searchParams, body });
    // A handler may pass a request it does not know to the real API
    if (out === NOT_MOCKED) return NOT_MOCKED;
    // Return copies so SWR sees new references after mutations
    return structuredClone(out);
  }
  return NOT_MOCKED;
}
