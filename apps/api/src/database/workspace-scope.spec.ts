import { scopeArgs, tenantColumn } from './workspace-scope';

describe('workspace scope', () => {
  const ws = '01890a5d-ac96-774b-bcce-b302099a8057';
  const other = '01890a5d-ac96-774b-bcce-b302099a8059';

  it('scopes every model with a workspaceId column, and Workspace by id', () => {
    expect(tenantColumn('Membership')).toBe('workspaceId');
    expect(tenantColumn('AuditLog')).toBe('workspaceId');
    expect(tenantColumn('AiRun')).toBe('workspaceId');
    expect(tenantColumn('Workspace')).toBe('id');
    expect(tenantColumn('User')).toBeNull();
    expect(tenantColumn('Organization')).toBeNull();
  });

  it('adds the workspace to a read with no filter', () => {
    expect(scopeArgs('Membership', 'findMany', undefined, ws)).toEqual({
      where: { AND: [{ workspaceId: ws }] },
    });
  });

  it('ANDs the workspace onto the caller filter, so another workspace finds nothing', () => {
    expect(
      scopeArgs(
        'Membership',
        'count',
        { where: { role: 'ADMIN', workspaceId: other } },
        ws,
      ),
    ).toEqual({
      where: { role: 'ADMIN', workspaceId: other, AND: [{ workspaceId: ws }] },
    });
  });

  it('keeps an AND the caller already wrote', () => {
    expect(
      scopeArgs(
        'Membership',
        'findMany',
        { where: { AND: { role: 'ADMIN' } } },
        ws,
      ),
    ).toEqual({ where: { AND: [{ role: 'ADMIN' }, { workspaceId: ws }] } });
  });

  it('adds the workspace next to a unique key', () => {
    const key = { workspaceId_userId: { workspaceId: other, userId: 'u' } };
    expect(scopeArgs('Membership', 'findUnique', { where: key }, ws)).toEqual({
      where: { ...key, AND: [{ workspaceId: ws }] },
    });
  });

  it('filters Workspace itself by id', () => {
    expect(
      scopeArgs('Workspace', 'update', { where: { slug: 'x' }, data: {} }, ws),
    ).toEqual({ where: { slug: 'x', AND: [{ id: ws }] }, data: {} });
  });

  it('writes the workspace on create, one row or many', () => {
    expect(
      scopeArgs('Membership', 'create', { data: { userId: 'u' } }, ws),
    ).toEqual({ data: { userId: 'u', workspaceId: ws } });
    expect(
      scopeArgs(
        'Membership',
        'createMany',
        { data: [{ userId: 'a' }, { userId: 'b', workspaceId: ws }] },
        ws,
      ),
    ).toEqual({
      data: [
        { userId: 'a', workspaceId: ws },
        { userId: 'b', workspaceId: ws },
      ],
    });
  });

  it('connects the workspace when the row sets relations with connect', () => {
    expect(
      scopeArgs(
        'Membership',
        'create',
        { data: { user: { connect: { id: 'u' } }, role: 'MEMBER' } },
        ws,
      ),
    ).toEqual({
      data: {
        user: { connect: { id: 'u' } },
        role: 'MEMBER',
        workspace: { connect: { id: ws } },
      },
    });
  });

  it('accepts a workspace relation that names the scoped workspace', () => {
    const data = {
      user: { connect: { id: 'u' } },
      workspace: { connect: { id: ws } },
    };
    expect(scopeArgs('Membership', 'create', { data }, ws)).toEqual({ data });
  });

  it('reads a Json column as a value, not as a relation', () => {
    expect(
      scopeArgs(
        'AuditLog',
        'create',
        { data: { action: 'X', detail: { create: 1, delete: 2 } } },
        ws,
      ),
    ).toEqual({
      data: { action: 'X', detail: { create: 1, delete: 2 }, workspaceId: ws },
    });
  });

  it.each([
    [
      'User',
      'update',
      { where: {}, data: { memberships: { deleteMany: {} } } },
    ],
    [
      'User',
      'create',
      { data: { email: 'a', memberships: { create: { workspaceId: other } } } },
    ],
    [
      'User',
      'upsert',
      { where: {}, create: {}, update: { memberships: { deleteMany: {} } } },
    ],
    [
      'User',
      'update',
      {
        where: {},
        data: { memberships: { connect: { workspaceId_userId: {} } } },
      },
    ],
    [
      'Workspace',
      'update',
      { where: {}, data: { memberships: { deleteMany: {} } } },
    ],
    ['Membership', 'update', { where: {}, data: { user: { delete: true } } }],
  ])('refuses a nested write through %s (%s)', (model, operation, args) => {
    expect(() => scopeArgs(model, operation, args, ws)).toThrow(
      /is not scoped/,
    );
  });

  it('lets a public model write its own columns', () => {
    const args = { where: { id: 'u' }, data: { name: 'Elie' } };
    expect(scopeArgs('User', 'update', args, ws)).toEqual(args);
  });

  it('scopes both sides of an upsert', () => {
    expect(
      scopeArgs(
        'Membership',
        'upsert',
        { where: {}, create: { userId: 'u' }, update: { role: 'ADMIN' } },
        ws,
      ),
    ).toEqual({
      where: { AND: [{ workspaceId: ws }] },
      create: { userId: 'u', workspaceId: ws },
      update: { role: 'ADMIN' },
    });
  });

  it.each([
    ['create', { data: { userId: 'u', workspaceId: other } }],
    ['createMany', { data: [{ userId: 'u', workspaceId: other }] }],
    ['update', { where: {}, data: { workspaceId: other } }],
    ['updateMany', { data: { workspaceId: { set: other } } }],
    ['upsert', { where: {}, create: {}, update: { workspaceId: other } }],
    ['create', { data: { workspace: { connect: { id: other } } } }],
  ])('refuses a %s that names another workspace', (operation, args) => {
    expect(() => scopeArgs('Membership', operation, args, ws)).toThrow();
  });

  it('refuses to create a workspace inside a scope', () => {
    expect(() =>
      scopeArgs('Workspace', 'create', { data: { name: 'x' } }, ws),
    ).toThrow(/outside forWorkspace/);
  });

  it('leaves public models alone', () => {
    const args = { where: { email: 'a@b.c' } };
    expect(scopeArgs('User', 'findFirst', args, ws)).toEqual(args);
  });
});
