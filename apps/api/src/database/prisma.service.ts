import { Injectable, OnApplicationShutdown } from '@nestjs/common';
import { Prisma, PrismaClient, PrismaPg } from '@repo/db';
import { scopedClient, type WorkspaceTx } from './workspace-scope';

// One scoped request holds a pooled connection for its whole callback, so the
// callback does database work only: AI, mail and storage calls run before or
// after it. maxWait is the wait for a free connection under load; timeout
// fails a callback that grew slow work instead of holding the connection.
const WORKSPACE_TRANSACTION = { maxWait: 5_000, timeout: 10_000 };

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnApplicationShutdown
{
  constructor() {
    const adapter = new PrismaPg({
      connectionString: process.env.DATABASE_URL,
    });

    super({
      adapter,
    });
  }

  /**
   * The only way into tenant tables. Runs `work` in one transaction where
   * every query on a model with a `workspaceId` column (and on `Workspace`
   * itself) is filtered to this workspace, and `app.workspace_id` and
   * `app.user_id` are set for row-level security (task-26). `set_config(...,
   * true)` lasts until the transaction ends, so the scope cannot leak into a
   * pooled connection's next request. Database work only inside `work`:
   * it must finish within WORKSPACE_TRANSACTION.timeout.
   *
   * @example
   * this.prisma.forWorkspace(scope.workspaceId, scope.userId, (tx) =>
   *   tx.membership.findMany({ select: { userId: true, role: true } }),
   * );
   */
  forWorkspace<T>(
    workspaceId: string,
    userId: string,
    work: (tx: WorkspaceTx) => Promise<T>,
  ): Promise<T> {
    return scopedClient(this, workspaceId).$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.workspace_id', ${workspaceId}, true), set_config('app.user_id', ${userId}, true)`;
      return work(tx);
    }, WORKSPACE_TRANSACTION);
  }

  /**
   * Rows with no workspace that belong to a user (an institution decision's
   * audit entry, an AI call made outside a club) are written here, so RLS can
   * tie them to that user: `INSERT ... RETURNING` is checked against the
   * SELECT policy, which for these rows needs `app.user_id`. The client has
   * no workspace filter: use it for public tables and rows with no workspace.
   *
   * @example
   * this.prisma.forUser(adminId, (tx) => tx.auditLog.create({ data }));
   */
  forUser<T>(
    userId: string,
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.user_id', ${userId}, true)`;
      return work(tx);
    }, WORKSPACE_TRANSACTION);
  }

  /**
   * Creates a workspace with its founder's ADMIN membership in one
   * transaction, so a club never exists without an admin. A new workspace
   * has no membership yet, so the scope is set in two steps: the user, then
   * the workspace once it has an id, which lets row-level security accept the
   * founder's first membership (a founder may join as ADMIN). `founderId` is
   * set here. Each call is its own transaction: a taken slug (P2002) throws
   * and the caller retries with another. The club's topic tags are written
   * here too, once the founder is its ADMIN (the policy asks for one).
   */
  forNewWorkspace(
    userId: string,
    data: Omit<Prisma.WorkspaceUncheckedCreateInput, 'founderId'>,
    subtopicIds: string[] = [],
  ): Promise<{ id: string; slug: string }> {
    return this.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.user_id', ${userId}, true)`;
      const workspace = await tx.workspace.create({
        data: { ...data, founderId: userId },
        select: { id: true, slug: true },
      });
      await tx.$queryRaw`SELECT set_config('app.workspace_id', ${workspace.id}, true)`;
      await tx.membership.create({
        data: { workspaceId: workspace.id, userId, role: 'ADMIN' },
      });
      if (subtopicIds.length > 0) {
        await tx.workspaceSubtopic.createMany({
          data: subtopicIds.map((subtopicId) => ({
            workspaceId: workspace.id,
            subtopicId,
          })),
        });
      }
      return workspace;
    }, WORKSPACE_TRANSACTION);
  }

  // Last: running jobs and open requests still use it (WorkerDrainService)
  async onApplicationShutdown() {
    await this.$disconnect();
  }
}
