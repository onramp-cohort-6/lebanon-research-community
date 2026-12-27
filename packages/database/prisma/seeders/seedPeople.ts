import { PrismaClient } from '../../src/generated/prisma/client';
import { subtopicIdsOf } from './seedTopics';

type PersonSeed = {
  email: string;
  name: string;
  headline?: string;
  city?: string;
  isAbroad?: boolean;
  isPlatformAdmin?: boolean;
  // Primary affiliation first; unit is the most specific unit's name
  affiliations?: { institution: string; unit?: string; title?: string }[];
  // Institution admin rights; unit null means the whole institution. A unit
  // admin verifies entries sent to that unit only, not to units below it,
  // until task-45 (so the FAS admin does not see Computer Science requests)
  adminOf?: { institution: string; unit?: string }[];
  interests?: string[]; // subtopic slugs
};

// Sign in as any of these through the magic link in Mailpit
export const PEOPLE: PersonSeed[] = [
  {
    email: 'admin@cedarscholar.local',
    name: 'Platform Admin',
    isPlatformAdmin: true,
  },
  {
    email: 'layla.haddad@aub.example',
    interests: [
      'machine-learning-methods',
      'natural-language-processing',
      'data-science',
    ],
    name: 'Layla Haddad',
    headline: 'Associate Professor of Computer Science',
    city: 'Beirut',
    affiliations: [
      {
        institution: 'aub',
        unit: 'Department of Computer Science',
        title: 'Associate Professor',
      },
    ],
    adminOf: [{ institution: 'aub', unit: 'Faculty of Arts and Sciences' }],
  },
  {
    email: 'research.office@aub.example',
    interests: ['data-science', 'education'],
    name: 'Nadine Saliba',
    headline: 'Research office, American University of Beirut',
    city: 'Beirut',
    affiliations: [{ institution: 'aub', title: 'Research Officer' }],
    adminOf: [{ institution: 'aub' }],
  },
  {
    email: 'karim.nassar@cnrs.example',
    interests: ['climate-science', 'marine-science', 'water-resources'],
    name: 'Karim Nassar',
    headline: 'Senior researcher, climate and marine sciences',
    city: 'Batroun',
    affiliations: [{ institution: 'cnrs-marine', title: 'Senior Researcher' }],
    adminOf: [{ institution: 'cnrs-marine' }],
  },
  {
    email: 'rana.khoury@lau.example',
    interests: ['biomedical-engineering', 'medical-imaging'],
    name: 'Rana Khoury',
    headline: 'Assistant Professor of Biomedical Engineering',
    city: 'Byblos',
    affiliations: [
      {
        institution: 'lau',
        unit: 'Department of Industrial and Mechanical Engineering',
        title: 'Assistant Professor',
      },
    ],
    adminOf: [{ institution: 'lau' }],
  },
  {
    email: 'elie.saad@aub.example',
    interests: ['robotics', 'reinforcement-learning'],
    name: 'Elie Saad',
    headline: 'PhD candidate in robotics',
    city: 'Beirut',
    affiliations: [
      {
        institution: 'aub',
        unit: 'Department of Electrical and Computer Engineering',
        title: 'PhD Candidate',
      },
    ],
  },
  {
    email: 'maya.fares@lu.example',
    interests: ['public-health-policy', 'epidemiology'],
    name: 'Maya Fares',
    headline: 'Lecturer in public health',
    city: 'Hadat',
    affiliations: [
      {
        institution: 'lu',
        unit: 'Department of Epidemiology',
        title: 'Lecturer',
      },
    ],
  },
  {
    email: 'omar.itani@example.com',
    interests: [
      'natural-language-processing',
      'arabic-language-processing',
      'machine-translation',
    ],
    name: 'Omar Itani',
    headline: 'Postdoctoral researcher in computational linguistics',
    city: 'Montreal',
    isAbroad: true,
    affiliations: [
      {
        institution: 'usj',
        unit: 'Faculté des sciences',
        title: 'Visiting Researcher',
      },
    ],
  },
];

async function unitId(
  prisma: PrismaClient,
  organizationId: string,
  name?: string,
) {
  if (!name) return null;
  const unit = await prisma.organizationUnit.findFirst({
    where: { organizationId, name },
    select: { id: true },
  });
  if (!unit) throw new Error(`Unknown unit "${name}"`);
  return unit.id;
}

/** Creates people, profiles, affiliations and admin rights; safe to re-run. */
export async function seedPeople(
  prisma: PrismaClient,
  institutions: Map<string, string>,
) {
  const org = (key: string) => {
    const id = institutions.get(key);
    if (!id) throw new Error(`Unknown institution "${key}"`);
    return id;
  };

  for (const person of PEOPLE) {
    const existed = await prisma.user.findUnique({
      where: { email: person.email },
      select: { id: true },
    });
    const user = await prisma.user.upsert({
      where: { email: person.email },
      create: {
        email: person.email,
        name: person.name,
        isConfirmed: true,
        isPlatformAdmin: person.isPlatformAdmin ?? false,
        onboardedAt: new Date(),
      },
      update: {},
      select: { id: true },
    });

    if (person.headline) {
      await prisma.researcherProfile.upsert({
        where: { userId: user.id },
        create: {
          userId: user.id,
          headline: person.headline,
          city: person.city ?? null,
          isAbroad: person.isAbroad ?? false,
        },
        update: {},
      });
    }

    // Only when this run creates the person, so a re-run keeps what they chose
    // since, an empty set included
    if (person.interests && !existed) {
      const ids = await subtopicIdsOf(prisma, person.interests);
      await prisma.researcherInterest.createMany({
        data: ids.map((subtopicId) => ({ userId: user.id, subtopicId })),
      });
    }

    for (const [index, aff] of (person.affiliations ?? []).entries()) {
      const organizationId = org(aff.institution);
      await prisma.affiliation.upsert({
        where: {
          userId_organizationId: { userId: user.id, organizationId },
        },
        create: {
          userId: user.id,
          organizationId,
          unitId: await unitId(prisma, organizationId, aff.unit),
          title: aff.title ?? null,
          isPrimary: index === 0,
        },
        update: {},
      });
    }

    for (const admin of person.adminOf ?? []) {
      const organizationId = org(admin.institution);
      const scope = await unitId(prisma, organizationId, admin.unit);
      const existing = await prisma.organizationAdmin.findFirst({
        where: { organizationId, userId: user.id, unitId: scope },
        select: { id: true },
      });
      if (!existing) {
        await prisma.organizationAdmin.create({
          data: { organizationId, userId: user.id, unitId: scope },
        });
      }
    }
  }

  console.log(`Seeded ${PEOPLE.length} people`);
}
