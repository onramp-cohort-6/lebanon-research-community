import type { WorkspaceListResponse } from '@repo/contracts';
import { fetcher } from '../api';
import * as db from './fixtures';

// A page asks for several mocked lists at once; they share one answer
const MAX_AGE_MS = 5_000;

let loadedAt = 0;
let loading: Promise<void> | null = null;

async function load() {
  const { workspaces } =
    await fetcher<WorkspaceListResponse>('/workspaces/mine');
  for (const real of workspaces) {
    for (const item of [...db.papers, ...db.sessions]) {
      if (item.workspace.slug === real.slug) item.workspace.id = real.id;
    }
  }
  db.myWorkspaces.splice(0, db.myWorkspaces.length, ...workspaces);
  loadedAt = Date.now();
}

/**
 * Gives the mocks the viewer's real clubs and roles (task-6), so their
 * membership checks agree with the API. The fake papers and sessions are
 * matched to the seeded clubs by slug, as a database makes its own ids; any
 * other club has none. A club not seen yet (just created) is looked up again.
 */
export async function syncMyWorkspaces(workspaceId?: string): Promise<void> {
  const known =
    !workspaceId || db.myWorkspaces.some((w) => w.id === workspaceId);
  if (known && Date.now() - loadedAt < MAX_AGE_MS) return;
  loading ??= load().finally(() => {
    loading = null;
  });
  await loading;
}
