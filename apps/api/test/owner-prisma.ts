// e2e fixtures only: the owner, which RLS does not bind. The app under test
// connects as cedar_app. Callers disconnect it in afterAll.
import { PrismaClient, PrismaPg } from '@repo/db';

let owner: PrismaClient | undefined;

/** One shared client on TEST_OWNER_DATABASE_URL (the migrating role). */
export function ownerPrisma(): PrismaClient {
  const connectionString = process.env.TEST_OWNER_DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'TEST_OWNER_DATABASE_URL is not set: e2e fixtures write tenant tables as the database owner (see apps/api/.env.example)',
    );
  }
  owner ??= new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  return owner;
}
