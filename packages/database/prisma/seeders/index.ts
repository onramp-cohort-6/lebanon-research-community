import { prisma } from '../../src/client';
import { seedTopics } from './seedTopics';
import {
  seedInstitutionRequesters,
  seedInstitutions,
} from './seedInstitutions';
import { seedPeople, PEOPLE } from './seedPeople';
import { seedWorkspaces } from './seedWorkspaces';
import { seedClubSessions } from './seedClubSessions';
import {
  seedAchievements,
  seedConnections,
  seedRatings,
} from './seedCommunity';
import { seedPapers } from './seedPapers';
import { seedPosts } from './seedPosts';

async function main() {
  // The platform admin approves the seeded institutions, so create it first
  const platformAdmin = PEOPLE.find((p) => p.isPlatformAdmin);
  if (!platformAdmin) throw new Error('Seed data needs a platform admin');
  const admin = await prisma.user.upsert({
    where: { email: platformAdmin.email },
    create: {
      email: platformAdmin.email,
      name: platformAdmin.name,
      isConfirmed: true,
      isPlatformAdmin: true,
      onboardedAt: new Date(),
    },
    update: {},
    select: { id: true },
  });

  await seedTopics(prisma); // before the people, clubs and papers it tags
  const institutions = await seedInstitutions(prisma, admin.id);
  await seedPeople(prisma, institutions);
  await seedInstitutionRequesters(prisma);
  await seedWorkspaces(prisma, institutions);
  await seedClubSessions(prisma);
  await seedAchievements(prisma, institutions);
  await seedConnections(prisma);
  await seedRatings(prisma);
  await seedPapers(prisma);
  await seedPosts(prisma, institutions);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
