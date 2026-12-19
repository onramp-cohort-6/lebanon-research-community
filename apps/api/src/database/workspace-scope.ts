import { Prisma, type PrismaClient } from '@repo/db';

type Args = Record<string, unknown>;

const CREATE_OPERATIONS = new Set([
  'create',
  'createMany',
  'createManyAndReturn',
]);
const UPDATE_OPERATIONS = new Set([
  'update',
  'updateMany',
  'updateManyAndReturn',
]);

type Column = 'id' | 'workspaceId';

const scalarEnums = Prisma as unknown as Record<
  string,
  Record<string, string> | undefined
>;

type DataModelField = { name: string; kind: string; type: string };
type RuntimeDataModel = {
  models: Record<string, { fields: DataModelField[] }>;
};

/** Each model's relation fields and the model they point at. */
let relationTargets: Record<string, Record<string, string>> | undefined;

/**
 * Reads the relations from the generated client once (`_runtimeDataModel`,
 * the only place Prisma 7 keeps them at run time). The read checks below need
 * to know where a relation leads; without it they cannot decide, so they
 * fail closed instead of guessing. The unit tests pin the shape, so a Prisma
 * upgrade that moves it fails CI, not production.
 */
export function loadDataModel(client: object): void {
  if (relationTargets) return;
  const dataModel = (client as { _runtimeDataModel?: RuntimeDataModel })
    ._runtimeDataModel;
  if (!dataModel?.models) {
    throw new Error(
      'workspace scope: the Prisma client has no _runtimeDataModel (did a Prisma upgrade move it?)',
    );
  }
  relationTargets = Object.fromEntries(
    Object.entries(dataModel.models).map(([model, { fields }]) => [
      model,
      Object.fromEntries(
        fields
          .filter((field) => field.kind === 'object')
          .map((field) => [field.name, field.type]),
      ),
    ]),
  );
}

function relationsOf(model: string): Record<string, string> {
  if (!relationTargets) {
    throw new Error(
      'workspace scope: loadDataModel(prisma) must run before the first scoped query',
    );
  }
  return relationTargets[model] ?? {};
}

/** A model's own columns; any other field in write data is a relation. */
function scalarFields(model: string): Record<string, string> {
  return scalarEnums[`${model}ScalarFieldEnum`] ?? {};
}

/**
 * The column that ties a model's rows to one workspace, or null for a public
 * model. Any model with a `workspaceId` column is a tenant table, so a new one
 * is scoped without a change here.
 */
export function tenantColumn(model: string): Column | null {
  if (model === Prisma.ModelName.Workspace) return 'id';
  return scalarFields(model).workspaceId ? 'workspaceId' : null;
}

const refuse = (workspaceId: string, reason: string) =>
  new Error(`forWorkspace(${workspaceId}): ${reason}`);

const isObject = (value: unknown): value is Args =>
  typeof value === 'object' && value !== null;

/** `{ connect: { id: workspaceId } }` and nothing else. */
function connectsTo(value: unknown, workspaceId: string): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const { connect, ...rest } = value as Args;
  if (Object.keys(rest).length > 0) return false;
  if (typeof connect !== 'object' || connect === null) return false;
  const keys = Object.keys(connect);
  return (
    keys.length === 1 &&
    keys[0] === 'id' &&
    (connect as Args).id === workspaceId
  );
}

/**
 * Checks one row of write data against the scope and says whether it uses
 * relations (Prisma's "checked" input), which decides how the workspace is
 * set. The filter covers only the top-level model, so nested writes would
 * escape it: `tx.user.update({ data: { memberships: { deleteMany: {} } } })`
 * would empty the user's memberships in every workspace. They are refused.
 *
 * The one exception is `connect` from a tenant row to a public row, where the
 * tenant row holds the key (`Membership.user`, through `userId`): it changes
 * only the scoped row. A `connect` the other way round writes the other row:
 * `tx.workspace.update({ data: { memberships: { connect: ... } } })` would
 * move another club's membership, role included, into this one. So it needs
 * the `<relation>Id` column on this model and a public target.
 */
function checkWrite(
  model: string,
  column: Column | null,
  row: unknown,
  workspaceId: string,
): { fields: Args; usesRelations: boolean } {
  const fields = (row ?? {}) as Args;
  const scalars = scalarFields(model);
  let usesRelations = false;
  for (const [field, value] of Object.entries(fields)) {
    if (field in scalars || value === undefined) continue;
    if (column === 'workspaceId' && field === 'workspace') {
      if (!connectsTo(value, workspaceId)) {
        throw refuse(
          workspaceId,
          `${model}.workspace must connect this workspace`,
        );
      }
    } else {
      const operations = Object.keys(value ?? {});
      const target = relationsOf(model)[field];
      const linksOwnKey =
        `${field}Id` in scalars &&
        target !== undefined &&
        tenantColumn(target) === null;
      if (
        !column ||
        !linksOwnKey ||
        operations.length === 0 ||
        operations.some((operation) => operation !== 'connect')
      ) {
        throw refuse(
          workspaceId,
          `nested ${operations.join('/')} through ${model}.${field} is not scoped: write that table with its own call`,
        );
      }
    }
    usesRelations = true;
  }
  let value = column ? fields[column] : undefined;
  // Prisma also takes `{ set: value }` for a column in update data
  if (isObject(value) && Object.keys(value).length === 1 && 'set' in value) {
    value = value.set;
  }
  if (value !== undefined && value !== workspaceId) {
    throw refuse(
      workspaceId,
      `${column} ${JSON.stringify(value)} is another workspace`,
    );
  }
  return { fields, usesRelations };
}

/**
 * Refuses an `include`, `select` or `_count` that reaches tenant rows from a
 * public model, at any depth. The filter only covers the top-level model, so
 * `tx.user.findUnique({ include: { memberships: true } })` would return the
 * user's memberships in every workspace, and so would
 * `tx.membership.findMany({ include: { user: { include: { memberships: true } } } })`.
 * From a tenant row, its relations stay in its workspace.
 */
function checkSelection(
  model: string,
  selection: unknown,
  workspaceId: string,
): void {
  if (!isObject(selection)) return;
  const relations = relationsOf(model);
  const fromPublic = tenantColumn(model) === null;
  const refuseRead = (field: string, target: string) =>
    refuse(
      workspaceId,
      `${model}.${field} reads ${target} rows of every workspace: query ${target} itself inside forWorkspace`,
    );
  for (const [field, value] of Object.entries(selection)) {
    if (!value) continue;
    if (field === '_count') {
      const counted =
        value === true
          ? Object.keys(relations)
          : Object.entries((isObject(value) && value.select) || {})
              .filter(([, on]) => Boolean(on))
              .map(([name]) => name);
      for (const name of counted) {
        const target = relations[name];
        if (fromPublic && target && tenantColumn(target)) {
          throw refuseRead(`_count.${name}`, target);
        }
      }
      continue;
    }
    const target = relations[field];
    if (!target) continue; // a column
    if (fromPublic && tenantColumn(target)) throw refuseRead(field, target);
    if (isObject(value)) {
      checkSelection(target, value.include, workspaceId);
      checkSelection(target, value.select, workspaceId);
    }
  }
}

/** The query arguments with the workspace filter added to a tenant model. */
export function scopeArgs(
  model: string,
  operation: string,
  args: Args | undefined,
  workspaceId: string,
): Args {
  const scoped: Args = { ...args };
  const column = tenantColumn(model);
  const check = (row: unknown) => checkWrite(model, column, row, workspaceId);
  checkSelection(model, scoped.include, workspaceId);
  checkSelection(model, scoped.select, workspaceId);

  if (!column) {
    // A public model is not filtered, but its writes must not reach a tenant
    // table through a relation
    [scoped.data, scoped.create, scoped.update].flat().forEach(check);
    return scoped;
  }

  // Prisma takes the workspace either as the scalar or, when the row already
  // sets relations, as a relation: the two forms cannot be mixed in one row
  const withWorkspace = (row: unknown): Args => {
    const { fields, usesRelations } = check(row);
    if (!usesRelations) return { ...fields, [column]: workspaceId };
    const relationForm: Args = { ...fields };
    delete relationForm[column];
    return { ...relationForm, workspace: { connect: { id: workspaceId } } };
  };

  // An upsert's create would make a new workspace too
  if (
    column === 'id' &&
    (CREATE_OPERATIONS.has(operation) || operation === 'upsert')
  ) {
    throw refuse(
      workspaceId,
      'create a workspace outside forWorkspace, a scope cannot make a new tenant',
    );
  }

  if (CREATE_OPERATIONS.has(operation)) {
    scoped.data = Array.isArray(scoped.data)
      ? scoped.data.map(withWorkspace)
      : withWorkspace(scoped.data);
    return scoped;
  }

  // Every other operation takes a where, unique ones included: Prisma accepts
  // an AND next to the unique key. ANDed, not overwritten, so a filter that
  // names another workspace finds nothing instead of this workspace's rows.
  const where = (scoped.where ?? {}) as Args;
  const and = where.AND === undefined ? [] : [where.AND].flat();
  scoped.where = { ...where, AND: [...and, { [column]: workspaceId }] };
  if (UPDATE_OPERATIONS.has(operation)) check(scoped.data);
  if (operation === 'upsert') {
    scoped.create = withWorkspace(scoped.create);
    check(scoped.update);
  }
  return scoped;
}

/**
 * Filters every query on a tenant model to one workspace. Used only through
 * `PrismaService.forWorkspace`, which also sets `app.workspace_id` for RLS.
 */
export const workspaceScope = (workspaceId: string) =>
  Prisma.defineExtension({
    name: 'workspaceScope',
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          return query(scopeArgs(model, operation, args, workspaceId));
        },
      },
    },
  });

/** A client whose every tenant query is filtered to one workspace. */
export const scopedClient = (prisma: PrismaClient, workspaceId: string) => {
  loadDataModel(prisma);
  return prisma.$extends(workspaceScope(workspaceId));
};

type ScopedClient = ReturnType<typeof scopedClient>;

/** The client a `forWorkspace` callback gets: every tenant query is filtered. */
export type WorkspaceTx = Parameters<
  Parameters<ScopedClient['$transaction']>[0]
>[0];
