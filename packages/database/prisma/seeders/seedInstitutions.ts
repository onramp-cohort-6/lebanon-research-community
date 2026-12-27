import { PrismaClient } from '../../src/generated/prisma/client';

type UnitSeed = {
  kind: 'FACULTY' | 'SCHOOL' | 'DEPARTMENT' | 'DIVISION' | 'CENTRE' | 'OTHER';
  name: string;
  shortName?: string;
  children?: UnitSeed[];
};

type InstitutionSeed = {
  key: string; // used by seedPeople to find the institution
  fixtureId?: number; // matches apps/web/lib/mock-api/fixtures.ts
  name: string;
  shortName: string;
  kind: 'UNIVERSITY' | 'COMPANY' | 'RESEARCH_CENTRE' | 'NGO' | 'GOVERNMENT';
  status: 'ACTIVE' | 'PENDING';
  requestedBy?: string; // email of the person in seedPeople who asked
  city: string;
  website?: string;
  parentKey?: string; // a link to another real organization
  units?: UnitSeed[];
};

// Public institutions. Faculties and departments are units, never
// organizations; parentKey links one real organization under another.
export const INSTITUTIONS: InstitutionSeed[] = [
  {
    key: 'aub',
    fixtureId: 101,
    name: 'American University of Beirut',
    shortName: 'AUB',
    kind: 'UNIVERSITY',
    status: 'ACTIVE',
    city: 'Beirut',
    website: 'https://www.aub.edu.lb',
    units: [
      {
        kind: 'FACULTY',
        name: 'Faculty of Arts and Sciences',
        shortName: 'FAS',
        children: [
          { kind: 'DEPARTMENT', name: 'Department of Computer Science' },
          { kind: 'DEPARTMENT', name: 'Department of Physics' },
        ],
      },
      {
        kind: 'FACULTY',
        name: 'Maroun Semaan Faculty of Engineering and Architecture',
        shortName: 'MSFEA',
        children: [
          {
            kind: 'DEPARTMENT',
            name: 'Department of Electrical and Computer Engineering',
            shortName: 'ECE',
          },
        ],
      },
      { kind: 'FACULTY', name: 'Faculty of Medicine', shortName: 'FM' },
    ],
  },
  {
    key: 'lau',
    fixtureId: 102,
    name: 'Lebanese American University',
    shortName: 'LAU',
    kind: 'UNIVERSITY',
    status: 'ACTIVE',
    city: 'Byblos',
    website: 'https://www.lau.edu.lb',
    units: [
      {
        kind: 'SCHOOL',
        name: 'School of Engineering',
        children: [
          {
            kind: 'DEPARTMENT',
            name: 'Department of Industrial and Mechanical Engineering',
          },
        ],
      },
      { kind: 'SCHOOL', name: 'School of Pharmacy' },
    ],
  },
  {
    key: 'usj',
    fixtureId: 103,
    name: 'Université Saint-Joseph',
    shortName: 'USJ',
    kind: 'UNIVERSITY',
    status: 'ACTIVE',
    city: 'Beirut',
    website: 'https://www.usj.edu.lb',
    units: [{ kind: 'FACULTY', name: 'Faculté des sciences', shortName: 'FS' }],
  },
  {
    key: 'lu',
    fixtureId: 104,
    name: 'Lebanese University',
    shortName: 'LU',
    kind: 'UNIVERSITY',
    status: 'ACTIVE',
    city: 'Hadat',
    website: 'https://www.ul.edu.lb',
    units: [
      {
        kind: 'FACULTY',
        name: 'Faculty of Public Health',
        children: [{ kind: 'DEPARTMENT', name: 'Department of Epidemiology' }],
      },
    ],
  },
  {
    key: 'uob',
    fixtureId: 105,
    name: 'University of Balamand',
    shortName: 'UOB',
    kind: 'UNIVERSITY',
    status: 'ACTIVE',
    city: 'Koura',
    website: 'https://www.balamand.edu.lb',
  },
  {
    key: 'cnrs',
    fixtureId: 106,
    name: 'National Council for Scientific Research',
    shortName: 'CNRS-L',
    kind: 'GOVERNMENT',
    status: 'ACTIVE',
    city: 'Beirut',
    website: 'https://www.cnrs.edu.lb',
  },
  {
    key: 'cnrs-marine',
    name: 'National Center for Marine Sciences',
    shortName: 'CNRS-L Marine',
    kind: 'RESEARCH_CENTRE',
    status: 'ACTIVE',
    city: 'Batroun',
    parentKey: 'cnrs',
  },
  {
    // A request waiting in the platform admin's console
    key: 'beirut-ai',
    name: 'Beirut Applied AI Institute',
    shortName: 'BAAI',
    kind: 'NGO',
    status: 'PENDING',
    requestedBy: 'omar.itani@example.com',
    city: 'Beirut',
  },
];

// Fixed ids for institutions the mocked screens also use, so mocked
// achievements and the verification queue point at real rows
const fixtureUuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

async function seedUnits(
  prisma: PrismaClient,
  organizationId: string,
  units: UnitSeed[],
  parentId: string | null,
  depth: number,
) {
  for (const unit of units) {
    const existing = await prisma.organizationUnit.findFirst({
      where: { organizationId, parentId, name: unit.name },
      select: { id: true },
    });
    const { id } =
      existing ??
      (await prisma.organizationUnit.create({
        data: {
          organizationId,
          parentId,
          depth,
          kind: unit.kind,
          name: unit.name,
          shortName: unit.shortName ?? null,
        },
        select: { id: true },
      }));
    await seedUnits(prisma, organizationId, unit.children ?? [], id, depth + 1);
  }
}

/**
 * Names who asked for each waiting request, once the people exist: only a
 * request with a requester can be approved. Also mends one seeded without.
 */
export async function seedInstitutionRequesters(prisma: PrismaClient) {
  for (const seed of INSTITUTIONS) {
    if (!seed.requestedBy) continue;
    const { id } = await prisma.user.findUniqueOrThrow({
      where: { email: seed.requestedBy },
      select: { id: true },
    });
    await prisma.organization.updateMany({
      where: { name: seed.name, status: 'PENDING', requestedById: null },
      data: { requestedById: id },
    });
  }
}

/** Creates the institutions and their units; safe to re-run. Returns ids by key. */
export async function seedInstitutions(
  prisma: PrismaClient,
  approvedById: string,
): Promise<Map<string, string>> {
  const ids = new Map<string, string>();

  for (const seed of INSTITUTIONS) {
    const parentId = seed.parentKey ? ids.get(seed.parentKey) : undefined;
    const existing = await prisma.organization.findFirst({
      where: { shortName: seed.shortName, name: seed.name },
      select: { id: true },
    });
    const { id } =
      existing ??
      (await prisma.organization.create({
        data: {
          ...(seed.fixtureId ? { id: fixtureUuid(seed.fixtureId) } : {}),
          name: seed.name,
          shortName: seed.shortName,
          kind: seed.kind,
          status: seed.status,
          city: seed.city,
          website: seed.website ?? null,
          parentId: parentId ?? null,
          depth: parentId ? 1 : 0,
          ...(seed.status === 'ACTIVE'
            ? { approvedById, approvedAt: new Date() }
            : {}),
        },
        select: { id: true },
      }));
    ids.set(seed.key, id);
    await seedUnits(prisma, id, seed.units ?? [], null, 0);
  }

  console.log(`Seeded ${INSTITUTIONS.length} institutions with their units`);
  return ids;
}
