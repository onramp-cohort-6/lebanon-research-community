import { PrismaClient } from '../../src/generated/prisma/client';
import type { MembershipRole } from '../../src/generated/prisma/client';
import { PEOPLE } from './seedPeople';

type WorkspaceSeed = {
  slug: string;
  name: string;
  kind: 'CLUB' | 'LAB';
  joinPolicy: 'OPEN' | 'APPROVAL_REQUIRED' | 'INVITE_ONLY';
  description: string;
  cadence: string;
  city: string | null;
  institution?: string; // key from seedInstitutions; required for a LAB
  unit?: string; // a unit of that institution
  // The founder is the first ADMIN; every workspace has one member per role
  members: { email: string; role: MembershipRole }[];
};

// Names and descriptions match the web app's mock fixtures
export const WORKSPACES: WorkspaceSeed[] = [
  {
    slug: 'beirut-ai-reading-club',
    name: 'Beirut AI Paper Reading Club',
    kind: 'CLUB',
    joinPolicy: 'APPROVAL_REQUIRED',
    description:
      'One landmark or recent machine-learning paper every week, read closely. Students welcome; we start each session with a plain-English walkthrough.',
    cadence: 'Weekly, Thursdays',
    city: 'Beirut',
    members: [
      { email: 'layla.haddad@aub.example', role: 'ADMIN' },
      { email: 'elie.saad@aub.example', role: 'MODERATOR' },
      { email: 'omar.itani@example.com', role: 'MEMBER' },
      { email: 'maya.fares@lu.example', role: 'MEMBER' },
    ],
  },
  {
    slug: 'biomed-journal-club',
    name: 'LAU Biomedical Journal Club',
    kind: 'CLUB',
    joinPolicy: 'OPEN',
    description:
      'Imaging, devices and clinical machine learning. Graduate students present; faculty respond.',
    cadence: 'Weekly, Tuesdays',
    city: 'Byblos',
    institution: 'lau',
    members: [
      { email: 'rana.khoury@lau.example', role: 'ADMIN' },
      { email: 'maya.fares@lu.example', role: 'MODERATOR' },
      { email: 'karim.nassar@cnrs.example', role: 'MEMBER' },
    ],
  },
  {
    slug: 'aub-ai-lab',
    name: 'AUB AI & Data Science Lab',
    kind: 'LAB',
    joinPolicy: 'INVITE_ONLY',
    description:
      'Research lab at the American University of Beirut. Drafts and internal papers stay private to lab members.',
    cadence: 'Weekly lab meeting',
    city: 'Beirut',
    institution: 'aub',
    unit: 'Department of Computer Science',
    members: [
      { email: 'layla.haddad@aub.example', role: 'ADMIN' },
      { email: 'research.office@aub.example', role: 'MODERATOR' },
      { email: 'elie.saad@aub.example', role: 'MEMBER' },
    ],
  },
];

/**
 * Creates every seeded person's personal workspace, then the clubs and the
 * lab with their members; safe to re-run.
 */
export async function seedWorkspaces(
  prisma: PrismaClient,
  institutions: Map<string, string>,
) {
  const userId = async (email: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { email } })).id;

  for (const person of PEOPLE) {
    const id = await userId(person.email);
    await prisma.workspace.upsert({
      where: { personalUserId: id },
      create: {
        slug: `personal-${id}`,
        name: 'Personal library',
        kind: 'PERSONAL',
        joinPolicy: 'INVITE_ONLY',
        founderId: id,
        personalUserId: id,
        memberships: { create: { userId: id, role: 'ADMIN' } },
      },
      update: {},
    });
  }

  for (const seed of WORKSPACES) {
    const organizationId = seed.institution
      ? institutions.get(seed.institution)
      : undefined;
    if (seed.institution && !organizationId) {
      throw new Error(`Unknown institution "${seed.institution}"`);
    }
    const unit = seed.unit
      ? await prisma.organizationUnit.findFirstOrThrow({
          where: { organizationId, name: seed.unit },
          select: { id: true },
        })
      : null;

    const workspace = await prisma.workspace.upsert({
      where: { slug: seed.slug },
      create: {
        slug: seed.slug,
        name: seed.name,
        kind: seed.kind,
        joinPolicy: seed.joinPolicy,
        description: seed.description,
        cadence: seed.cadence,
        city: seed.city,
        founderId: await userId(seed.members[0].email),
        organizationId: organizationId ?? null,
        unitId: unit?.id ?? null,
      },
      update: {},
      select: { id: true },
    });

    for (const member of seed.members) {
      const memberId = await userId(member.email);
      await prisma.membership.upsert({
        where: {
          workspaceId_userId: { workspaceId: workspace.id, userId: memberId },
        },
        create: {
          workspaceId: workspace.id,
          userId: memberId,
          role: member.role,
        },
        update: {},
      });
    }
  }

  console.log(
    `Seeded ${PEOPLE.length} personal workspaces and ${WORKSPACES.length} clubs and labs`,
  );
}
