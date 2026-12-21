import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import type { PrismaClient } from '@repo/db';
import { AppModule } from '../src/app.module';
import { setupApp } from '../src/app.setup';
import { ownerPrisma } from './owner-prisma';
import { ClubUpdatesService } from '../src/club-updates/club-updates.service';
import { beirutDay } from '../src/club-updates/club-updates.rules';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import {
  CLUB_UPDATES_QUEUE,
  CLUB_UPDATES_SCHEDULER,
} from '../src/club-updates/club-updates.constants';

const HOUR = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR;

interface MailpitMessage {
  ID: string;
  Subject: string;
}

// The daily club updates email (task-78) through the real service, Postgres,
// queue, SMTP and Mailpit. The cron is not waited for: the service's plan and
// send run directly. Mailpit is shared, so every search is by a unique address.
describe('Club updates email (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaClient;
  let service: ClubUpdatesService;
  const run = `cu${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const base = process.env.MAILPIT_API_URL;
  const userIds: string[] = [];
  const clubIds: Record<string, string> = {};
  const people: Record<string, { id: string; email: string }> = {};
  const addresses: string[] = [];
  // The plan job uses today's Beirut day, so the tests do too
  const today = beirutDay(new Date());
  const tomorrow = beirutDay(new Date(Date.now() + DAY_MS));
  // The plan's window: the 24 hours up to now
  const window = () => ({
    since: new Date(Date.now() - DAY_MS).toISOString(),
    until: new Date().toISOString(),
  });

  const person = async (label: string, clubUpdates: boolean) => {
    const email = `${label}-${run}@email-test.example`;
    const u = await prisma.user.create({
      data: { email, name: label, onboardedAt: new Date() },
    });
    userIds.push(u.id);
    addresses.push(email);
    people[label] = { id: u.id, email };
    await prisma.emailPreference.create({
      data: { userId: u.id, clubUpdates },
    });
  };
  const club = async (label: string, members: string[]) => {
    const w = await prisma.workspace.create({
      data: {
        slug: `cu-${run}-${label.toLowerCase()}`,
        name: `Club ${label} ${run}`,
        kind: 'CLUB',
        joinPolicy: 'APPROVAL_REQUIRED',
      },
    });
    clubIds[label] = w.id;
    await prisma.membership.createMany({
      data: members.map((who) => ({
        workspaceId: w.id,
        userId: people[who]!.id,
      })),
    });
  };
  const paper = async (clubLabel: string, title: string, createdAt?: Date) => {
    const p = await prisma.paper.create({
      data: {
        title,
        doi: `10.1000/${run}-${title.toLowerCase().replace(/\W+/g, '-')}`,
      },
    });
    await prisma.workspacePaper.create({
      data: {
        workspaceId: clubIds[clubLabel]!,
        paperId: p.id,
        ...(createdAt ? { createdAt } : {}),
      },
    });
  };
  const session = (
    clubLabel: string,
    title: string,
    startsInHours: number,
    extra: { createdAt?: Date; updatedAt?: Date } = {},
  ) =>
    prisma.clubSession.create({
      data: {
        workspaceId: clubIds[clubLabel]!,
        title,
        startsAt: new Date(Date.now() + startsInHours * HOUR),
        location: 'Room 1',
        ...extra,
      },
    });

  const search = async (address: string): Promise<MailpitMessage[]> => {
    const res = await fetch(
      `${base}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
    );
    return ((await res.json()) as { messages: MailpitMessage[] }).messages;
  };
  /** Waits for at least `count` messages to the address, then returns them all. */
  const mailTo = async (address: string, count = 1) => {
    const deadline = Date.now() + 15_000;
    let messages = await search(address);
    while (messages.length < count && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      messages = await search(address);
    }
    return messages;
  };
  /** Waits for the email to the address with this subject. */
  const mailWithSubject = async (address: string, subject: string) => {
    const deadline = Date.now() + 15_000;
    for (;;) {
      const found = (await search(address)).find((m) => m.Subject === subject);
      if (found || Date.now() > deadline) return found;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 1500));
  const status = async (who: string, day: string) =>
    (
      await prisma.$queryRaw<{ status: string }[]>`
        SELECT status FROM club_updates_email
        WHERE user_id = ${people[who]!.id}::uuid AND day = ${day}::date`
    )[0]?.status;

  beforeAll(async () => {
    if (!base) {
      throw new Error(
        'MAILPIT_API_URL is not set: this test reads the sent email from Mailpit (see apps/api/.env.example)',
      );
    }
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupApp(app);
    await app.init();
    service = app.get(ClubUpdatesService);
    prisma = ownerPrisma();

    for (const who of [
      'reader',
      'quiet',
      'off',
      'idle',
      'repeat',
      'mover',
      'late',
    ]) {
      await person(who, who !== 'off');
    }
    await club('A', ['reader', 'off', 'repeat', 'mover']);
    await club('B', ['reader', 'mover']);
    await club('C', []); // nobody here: reader never joined it
    await club('D', ['idle']);
    await club('E', ['late']); // its paper comes in a test

    // New in A: an upcoming session and a paper; a past session and a draft that must stay out
    await session('A', 'Upcoming in A', 24);
    await session('A', 'Already over in A', -2);
    await paper('A', 'Paper in A');
    const pdf = await prisma.storedFile.create({
      data: {
        ownerId: people.reader!.id,
        workspaceId: clubIds.A!,
        purpose: 'PAPER_PDF',
        status: 'READY',
        objectKey: `paper-pdfs/${randomUUID()}.pdf`,
        contentType: 'application/pdf',
        sizeBytes: 1000,
        originalName: 'draft.pdf',
        uploadedAt: new Date(),
      },
    });
    await prisma.workspacePaper.create({
      data: {
        workspaceId: clubIds.A!,
        pdfFileId: pdf.id,
        title: 'Private draft in A',
      },
    });
    // B: a session made last week, moved today
    await session('B', 'Moved in B', 48, {
      createdAt: new Date(Date.now() - 7 * DAY_MS),
      updatedAt: new Date(),
    });
    // C: new things reader must never see
    await session('C', 'Secret session in C', 24);
    await paper('C', 'Secret paper in C');
    // D: nothing new, only an old session and an old paper
    const old = new Date(Date.now() - 5 * DAY_MS);
    await session('D', 'Old in D', 24, { createdAt: old, updatedAt: old });
    await paper('D', 'Old paper in D', old);
  }, 60_000);

  afterAll(async () => {
    const inClubs = { workspaceId: { in: Object.values(clubIds) } };
    await prisma.workspacePaper.deleteMany({ where: inClubs });
    await prisma.storedFile.deleteMany({ where: inClubs });
    await prisma.workspace.deleteMany({
      where: { id: { in: Object.values(clubIds) } },
    });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.paper.deleteMany({
      where: { doi: { startsWith: `10.1000/${run}` } },
    });
    for (const address of addresses) {
      await fetch(
        `${base}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`,
        { method: 'DELETE' },
      );
    }
    await app.close();
  }, 30_000);

  it('keeps no daily slot in a test run, so the real 08:00 plan never runs mid-test', async () => {
    const queue = app.get<Queue>(getQueueToken(CLUB_UPDATES_QUEUE));
    expect(await queue.getJobScheduler(CLUB_UPDATES_SCHEDULER)).toBeUndefined();
  });

  it('sends one email listing the new things in both of the person clubs', async () => {
    const result = await service.send({
      userId: people.reader!.id,
      day: today,
      ...window(),
    });
    expect(result).toBe('SENT');

    const messages = await mailTo(people.reader!.email);
    expect(messages).toHaveLength(1);
    expect(messages[0]?.Subject).toBe("What's new in your clubs");
    const id = messages[0]!.ID;
    const full = (await (
      await fetch(`${base}/api/v1/message/${id}`)
    ).json()) as {
      Text: string;
    };
    expect(full.Text).toContain(`Club A ${run}`);
    expect(full.Text).toContain(`Club B ${run}`);
    expect(full.Text).toContain('New session: Upcoming in A');
    expect(full.Text).toContain('New paper: Paper in A');
    expect(full.Text).toContain('Session updated: Moved in B');
    expect(full.Text).not.toContain('Already over in A');
    expect(full.Text).not.toContain('Private draft');
    // A club the person never joined
    expect(full.Text).not.toContain('Secret');
    expect(full.Text).not.toContain(`Club C ${run}`);

    const headers = (await (
      await fetch(`${base}/api/v1/message/${id}/headers`)
    ).json()) as Record<string, string[]>;
    expect(headers['List-Unsubscribe']?.[0]).toContain('/email/unsubscribe');
    expect(headers['List-Unsubscribe-Post']).toBeDefined();
    expect(await status('reader', today)).toBe('SENT');
  }, 30_000);

  it('does not send a second email for the same day, however often it runs', async () => {
    const first = await service.send({
      userId: people.repeat!.id,
      day: today,
      ...window(),
    });
    expect(first).toBe('SENT');
    await mailTo(people.repeat!.email);

    const again = await service.send({
      userId: people.repeat!.id,
      day: today,
      ...window(),
    });
    expect(again).toBe('SKIPPED');
    await service.plan(new Date());
    await service.plan(new Date());
    await settle();

    expect(await search(people.repeat!.email)).toHaveLength(1);
  }, 30_000);

  it('lists only the clubs the person is in when it is sent', async () => {
    await prisma.membership.delete({
      where: {
        workspaceId_userId: {
          workspaceId: clubIds.B!,
          userId: people.mover!.id,
        },
      },
    });
    const result = await service.send({
      userId: people.mover!.id,
      day: tomorrow,
      ...window(),
    });
    expect(result).toBe('SENT');

    // Only this send names one club; another test's plan run may add others
    const second = (await mailWithSubject(
      people.mover!.email,
      `What's new in Club A ${run}`,
    ))!;
    expect(second).toBeDefined();
    const full = (await (
      await fetch(`${base}/api/v1/message/${second.ID}`)
    ).json()) as { Text: string };
    expect(full.Text).toContain('Upcoming in A');
    expect(full.Text).not.toContain('Moved in B');
    expect(full.Text).not.toContain(`Club B ${run}`);
  }, 30_000);

  it('leaves what came after the planned window to the next email', async () => {
    // Days of their own: no plan run in another test touches them
    const cut = new Date();
    await paper('E', 'Late paper in E', new Date(cut.getTime() + 60_000));
    const late = (day: string, from: Date) =>
      service.send({
        userId: people.late!.id,
        day,
        since: from.toISOString(),
        until: new Date(from.getTime() + DAY_MS).toISOString(),
      });

    // The run for the window that ends at `cut`, however late it runs
    expect(await late('2031-01-01', new Date(cut.getTime() - DAY_MS))).toBe(
      'EMPTY',
    );
    // The next window starts where that one ended, so the paper is not lost
    expect(await late('2031-01-02', cut)).toBe('SENT');
    const messages = await mailTo(people.late!.email);
    expect(messages).toHaveLength(1);
    const full = (await (
      await fetch(`${base}/api/v1/message/${messages[0]!.ID}`)
    ).json()) as { Text: string };
    expect(full.Text).toContain('New paper: Late paper in E');
  }, 30_000);

  it('sends nothing to a person with Club updates off, and queues no job for them', async () => {
    await service.plan(new Date());
    await settle();

    expect(
      await prisma.$queryRaw`SELECT 1 FROM club_updates_email WHERE user_id = ${people.off!.id}::uuid`,
    ).toHaveLength(0);
    expect(await search(people.off!.email)).toHaveLength(0);

    // A person who turned it off after the plan ran is skipped too
    const result = await service.send({
      userId: people.off!.id,
      day: today,
      ...window(),
    });
    expect(result).toBe('SKIPPED');
    expect(await search(people.off!.email)).toHaveLength(0);
  }, 30_000);

  it('sends nothing when nothing is new, and records an empty day', async () => {
    const result = await service.send({
      userId: people.idle!.id,
      day: tomorrow,
      ...window(),
    });
    expect(result).toBe('EMPTY');
    await settle();

    expect(await search(people.idle!.email)).toHaveLength(0);
    expect(await status('idle', tomorrow)).toBe('EMPTY');
    // A person in no club at all
    expect(
      await service.send({
        userId: people.quiet!.id,
        day: tomorrow,
        ...window(),
      }),
    ).toBe('EMPTY');
  }, 30_000);
});
