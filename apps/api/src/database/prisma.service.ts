import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient, PrismaPg } from '@repo/db';
import { scopedClient, type WorkspaceTx } from './workspace-scope';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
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
   * pooled connection's next request.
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
    });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
