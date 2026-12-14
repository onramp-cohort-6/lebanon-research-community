# API

NestJS backend on port 3001.

## Development

```bash
npm run dev          # Start in watch mode
npm run test         # Unit tests
npm run test:e2e     # E2E tests (needs the Docker services: npm run services:init)
npm run lint:fix     # Auto-fix lint + formatting
```

## Generate scaffolding

```bash
nest generate module <name>
nest generate service <name>
nest generate controller <name>
```

## Structure

```
src/
  auth/           # Magic-link sign-in and sign-up, guards, sessions, rate limits
  users/          # PATCH /me (first-visit form), PUT/DELETE /me/avatar
  organizations/  # GET /institutions, platform admin institution console
  achievements/   # The achievement ledger, the verification queue and decisions
  files/          # Presigned uploads, upload checks, file links, hourly cleanup
  storage/        # StorageService: the only code that talks to the S3 bucket
  database/       # PrismaService — the single Prisma client wrapper
  mail/           # BullMQ queue + processor for outbound email
  config/         # Environment variable validation
  common/         # ZodValidationPipe and cross-cutting utilities
```

## Conventions

See [`../../AGENTS.md`](../../AGENTS.md) for the full set. Highlights:

- DTOs come from [`@repo/contracts`](../../packages/contracts/) — never define them in this app.
- Validate every request with `ZodValidationPipe`.
- Database access only through injected `PrismaService`.
- Tenant-scoped queries always filter by `workspaceId`.
- Never accept file bytes: use `FilesService` and presigned uploads.
