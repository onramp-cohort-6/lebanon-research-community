import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service';
import type { NotificationsService } from '../notifications/notifications.service';
import type { ResearchersService } from '../researchers/researchers.service';
import { JoinRequestsService } from './join-requests.service';

describe('JoinRequestsService.join', () => {
  const club = {
    id: '01890a5d-ac96-774b-bcce-b302099a8057',
    slug: 'readers',
    name: 'Readers',
  };
  const userId = '01890a5d-ac96-774b-bcce-b302099a8058';
  const queryRaw = jest.fn();
  const membershipCreate = jest.fn();
  const requestCreate = jest.fn();
  const adminsFind = jest.fn();
  const userFind = jest.fn();
  const notifyCreate = jest.fn();
  const dispatch = jest.fn();
  const findUnique = jest.fn();
  const forWorkspace = jest.fn(
    (_workspaceId: string, _userId: string, work: (tx: unknown) => unknown) =>
      work({
        $queryRaw: queryRaw,
        joinRequest: { create: requestCreate },
        membership: { create: membershipCreate, findMany: adminsFind },
        user: { findUnique: userFind },
      }),
  );
  const service = new JoinRequestsService(
    { forWorkspace, workspace: { findUnique } } as unknown as PrismaService,
    {
      isVisible: jest.fn().mockResolvedValue(true),
    } as unknown as ResearchersService,
    { create: notifyCreate, dispatch } as unknown as NotificationsService,
  );

  const joinWith = (
    joinPolicy: 'OPEN' | 'APPROVAL_REQUIRED',
    isMember: boolean,
    hasPending: boolean,
  ) => {
    findUnique.mockResolvedValue({ ...club, joinPolicy });
    queryRaw.mockResolvedValue([{ isMember, hasPending }]);
    return service.join('readers', userId, {});
  };

  beforeEach(() => {
    jest.clearAllMocks();
    requestCreate.mockResolvedValue({ id: 'request-1' });
    userFind.mockResolvedValue({ name: 'Sara Mansour' });
    adminsFind.mockResolvedValue([
      { userId: 'admin-1' },
      { userId: 'admin-2' },
    ]);
    notifyCreate.mockResolvedValueOnce('n-1').mockResolvedValueOnce('n-2');
  });

  it('refuses a member without writing', async () => {
    await expect(joinWith('OPEN', true, false)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(membershipCreate).not.toHaveBeenCalled();
    expect(requestCreate).not.toHaveBeenCalled();
  });

  it('refuses a second waiting request without writing', async () => {
    await expect(
      joinWith('APPROVAL_REQUIRED', false, true),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(membershipCreate).not.toHaveBeenCalled();
    expect(requestCreate).not.toHaveBeenCalled();
  });

  it('files a request on an approval club', async () => {
    await joinWith('APPROVAL_REQUIRED', false, false);
    expect(requestCreate).toHaveBeenCalledTimes(1);
    expect(membershipCreate).not.toHaveBeenCalled();
  });

  it('adds a member to an open club', async () => {
    await joinWith('OPEN', false, false);
    expect(membershipCreate).toHaveBeenCalledTimes(1);
    expect(requestCreate).not.toHaveBeenCalled();
  });

  it('tells every admin of an approval club, in the same transaction', async () => {
    await joinWith('APPROVAL_REQUIRED', false, false);

    expect(notifyCreate).toHaveBeenCalledTimes(2);
    expect(notifyCreate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userId: 'admin-2',
        workspaceId: club.id,
        kind: 'JOIN_REQUEST',
        text: 'Sara Mansour asked to join Readers',
        key: 'join-request:request-1:admin-2',
      }),
    );
    expect(dispatch).toHaveBeenCalledWith(['n-1', 'n-2'], club.id);
  });

  it('tells nobody when an open club takes the person', async () => {
    await joinWith('OPEN', false, false);
    expect(notifyCreate).not.toHaveBeenCalled();
  });

  it('reads both facts in one statement', async () => {
    await joinWith('OPEN', false, false);
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });
});

describe('JoinRequestsService.review', () => {
  const scope = {
    workspaceId: '01890a5d-ac96-774b-bcce-b302099a8057',
    userId: '01890a5d-ac96-774b-bcce-b302099a8058',
    role: 'ADMIN' as const,
  };
  const person = '01890a5d-ac96-774b-bcce-b302099a8059';
  const requestFind = jest.fn();
  const requestUpdate = jest.fn();
  const membershipFind = jest.fn();
  const membershipCreate = jest.fn();
  const workspaceFind = jest.fn();
  const notifyCreate = jest.fn();
  const dispatch = jest.fn();
  const forWorkspace = jest.fn(
    (_workspaceId: string, _userId: string, work: (tx: unknown) => unknown) =>
      work({
        joinRequest: { findFirst: requestFind, updateMany: requestUpdate },
        membership: { findFirst: membershipFind, create: membershipCreate },
        workspace: { findFirst: workspaceFind },
      }),
  );
  const service = new JoinRequestsService(
    { forWorkspace } as unknown as PrismaService,
    {} as unknown as ResearchersService,
    { create: notifyCreate, dispatch } as unknown as NotificationsService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    requestFind.mockResolvedValue({ userId: person });
    requestUpdate.mockResolvedValue({ count: 1 });
    membershipFind.mockResolvedValue(null);
    workspaceFind.mockResolvedValue({ name: 'Readers', slug: 'readers' });
    notifyCreate.mockResolvedValue('n-1');
  });

  it('tells the person of an approval', async () => {
    await service.review(scope, 'request-1', { decision: 'APPROVE' });

    expect(notifyCreate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        userId: person,
        kind: 'JOIN_APPROVED',
        text: 'Your request to join Readers was approved',
        href: '/clubs/readers',
      }),
    );
    expect(dispatch).toHaveBeenCalledWith(['n-1'], scope.workspaceId);
  });

  it('tells the person of a refusal', async () => {
    await service.review(scope, 'request-1', { decision: 'REJECT' });

    expect(notifyCreate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        kind: 'JOIN_REFUSED',
        text: 'Your request to join Readers was not accepted',
      }),
    );
  });

  it('tells nobody when someone else decided first', async () => {
    requestUpdate.mockResolvedValue({ count: 0 });

    await expect(
      service.review(scope, 'request-1', { decision: 'APPROVE' }),
    ).rejects.toThrow();

    expect(notifyCreate).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });
});
