import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '../database/prisma.service';
import type { ResearchersService } from '../researchers/researchers.service';
import { JoinRequestsService } from './join-requests.service';

describe('JoinRequestsService.join', () => {
  const club = { id: '01890a5d-ac96-774b-bcce-b302099a8057' };
  const userId = '01890a5d-ac96-774b-bcce-b302099a8058';
  const queryRaw = jest.fn();
  const membershipCreate = jest.fn();
  const requestCreate = jest.fn();
  const findUnique = jest.fn();
  const forWorkspace = jest.fn(
    (_workspaceId: string, _userId: string, work: (tx: unknown) => unknown) =>
      work({
        $queryRaw: queryRaw,
        membership: { create: membershipCreate },
        joinRequest: { create: requestCreate },
      }),
  );
  const service = new JoinRequestsService(
    { forWorkspace, workspace: { findUnique } } as unknown as PrismaService,
    {
      isVisible: jest.fn().mockResolvedValue(true),
    } as unknown as ResearchersService,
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

  beforeEach(() => jest.clearAllMocks());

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

  it('reads both facts in one statement', async () => {
    await joinWith('OPEN', false, false);
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });
});
