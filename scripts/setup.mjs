// One-command project setup: `npm run setup`. Safe to re-run at any time.
// Uses only Node built-ins because it runs before dependencies are installed.
import { execSync } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  readFileSync,
} from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

function step(title) {
  console.log(`\n▶ ${title}`);
}

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

function run(command, hint) {
  try {
    execSync(command, { cwd: root, stdio: 'inherit' });
  } catch {
    fail(
      `\`${command}\` failed.${hint ? ` ${hint}` : ' See the output above.'}`,
    );
  }
}

step('Checking Node.js');
const required = Number(
  readFileSync(resolve(root, '.nvmrc'), 'utf8').trim().split('.')[0],
);
const current = Number(process.versions.node.split('.')[0]);
if (current < required) {
  fail(
    `Node.js ${required} or newer is required, you have ${process.versions.node}. Install it from https://nodejs.org/ and run this again.`,
  );
}
console.log(`Node.js ${process.versions.node}`);

step('Checking Docker');
try {
  execSync('docker info', { stdio: 'ignore' });
  console.log('Docker is running');
} catch {
  fail(
    'Docker is not running. Install Docker Desktop from https://www.docker.com/, start it, wait until it is ready, and run this again.',
  );
}

// The keys a .env file sets, from lines like `NAME=value`
function keysOf(text) {
  return new Set(
    text
      .split(/\r?\n/)
      .map((line) => /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1])
      .filter(Boolean),
  );
}

step('Creating .env files');
for (const dir of ['apps/api', 'apps/web', 'packages/database']) {
  const target = resolve(root, dir, '.env');
  if (existsSync(target)) {
    // Keep every value already set, but add the keys .env.example gained
    // since this file was made (for example SMTP_URL in task-77). Only key
    // names are printed: values can be secrets.
    const example = readFileSync(resolve(root, dir, '.env.example'), 'utf8');
    const have = keysOf(readFileSync(target, 'utf8'));
    const missing = example.split(/\r?\n/).filter((line) => {
      const key = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/.exec(line)?.[1];
      return key && !have.has(key);
    });
    if (missing.length === 0) {
      console.log(`${dir}/.env already exists, keeping it`);
    } else {
      appendFileSync(
        target,
        `\n# Added by npm run setup from .env.example\n${missing.join('\n')}\n`,
      );
      const names = missing.map((line) => line.split('=')[0].trim());
      console.log(
        `${dir}/.env already exists, kept its values and added: ${names.join(', ')}`,
      );
    }
  } else {
    copyFileSync(resolve(root, dir, '.env.example'), target);
    console.log(`${dir}/.env created`);
  }
}

step('Installing dependencies (the first time takes a few minutes)');
run('npm install --no-audit --no-fund');

step('Starting Postgres, Redis, Meilisearch, Mailpit and storage');
run(
  'npm run services:init',
  'If a port is already allocated, stop whatever is using it (5433, 6380, 8025 or 1025) and run this again.',
);

step('Preparing the database');
run('npm run db:deploy');
run('npm run db:app-role');
run('npm run db:seed');

console.log(`
✔ Setup complete. Start the project with:

    npm run dev

Then open http://localhost:3000 and sign in as admin@cedarscholar.local
(or any new address: the link creates the account).
The sign-in link arrives in Mailpit: http://localhost:8025
`);
