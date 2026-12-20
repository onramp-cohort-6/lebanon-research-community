/**
 * Gives the `cedar_app` role its password and LOGIN (task-26). The migrations
 * create the role without either, because a password must never be in git.
 * The API and workers connect as this role, which row-level security binds.
 *
 *   npm run db:app-role      run once per database, after the migrations
 *
 * Connects as the owner (DATABASE_URL) and reads the password from
 * CEDAR_APP_PASSWORD. Safe to re-run: it sets the same password again.
 */
import 'dotenv/config';
import { Client } from 'pg';

const ROLE = 'cedar_app';

async function main() {
  const password = process.env.CEDAR_APP_PASSWORD;
  if (!password) {
    throw new Error(
      `CEDAR_APP_PASSWORD is not set: choose a password for the ${ROLE} role`,
    );
  }
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const role = await client.query(
      'SELECT 1 FROM pg_roles WHERE rolname = $1',
      [ROLE],
    );
    if (role.rowCount === 0) {
      throw new Error(
        `The ${ROLE} role does not exist: run the migrations first`,
      );
    }
    // format(%L) quotes the password as a literal, so it is never concatenated
    const { rows } = await client.query<{ statement: string }>(
      `SELECT format('ALTER ROLE ${ROLE} WITH LOGIN PASSWORD %L', $1::text) AS statement`,
      [password],
    );
    await client.query(rows[0].statement);
    console.log(`${ROLE} can log in with the password from CEDAR_APP_PASSWORD`);
  } finally {
    await client.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
