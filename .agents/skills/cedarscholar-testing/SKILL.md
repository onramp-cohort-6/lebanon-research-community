---
name: cedarscholar-testing
description: Use when writing, reviewing or fixing tests in CedarScholar (Jest unit specs, apps/api/test e2e specs), when an AI wrote the tests, when a test is flaky, or when turning a backlog task's acceptance criteria into tests. Choosing the test level, tenant isolation tests with uneven seeds, over-mocking, proving a test can fail, from the course's Quality Engineering Handbook (QE).
---

# Testing and quality (CedarScholar)

Source: _Session 17, Quality Engineering Handbook_ (cited as `QE §n`).

What CedarScholar has today:

- **Unit tests:** Jest, as `*.spec.ts` next to the code, with `PrismaService` mocked.
- **E2E tests:** Jest, in `apps/api/test/*.e2e-spec.ts`, against the real Postgres, Redis and Mailpit (`npm run services:init` first).
- **Static checks:** TypeScript and ESLint.
- **CI:** runs all of them on every PR.

There is no browser end-to-end tool (Playwright) yet. Adding one is a team decision; see the bottom of this skill.

## Pick the cheapest level that can see the bug (QE §2, §8)

| Bug                                                        | Level         | Here                                           |
| ---------------------------------------------------------- | ------------- | ---------------------------------------------- |
| A string passed where a number is expected                 | Static        | `npm run check-types`, `npm run lint`          |
| Wrong ranking maths, a join rule, a verification state machine | Unit      | `*.service.spec.ts` with Prisma mocked         |
| A query missing `workspaceId`, a unique or CHECK constraint, a migration | Integration | `apps/api/test/*.e2e-spec.ts` on real Postgres |
| A whole user flow in the browser (sign in, join, read)     | Browser E2E   | Not set up yet                                 |

**A mocked Prisma cannot prove a query is right.** If the bug would live in a `where` clause, a constraint or a migration, the test must hit the real database (QE §2.3, §9.2).

## Tenant isolation tests: uneven seeds (QE §7.3)

The #1 bug in this codebase would be one club seeing another's data. Seed two workspaces with **different** counts (A gets 3 papers, B gets 2) and assert the **exact** count:

```ts
it("lists only the caller's workspace papers", async () => {
  const res = await agent(memberOfA).get(`/workspaces/${wsA}/papers`).expect(200);
  expect(res.body.items).toHaveLength(3); // 5 = leak; 2 = wrong tenant
  expect(res.body.items.every((p) => p.workspaceId === wsA)).toBe(true);
});
```

Do the same for:

- chunks and search results (task-21: B's chunks never appear in A's results)
- AI output, notes and chats (task-23)
- fetching another workspace's resource by its id: with `findFirst({ where: { id, workspaceId } })` (`AGENTS.md`) it isn't found, so assert a 404 and that nothing of it comes back

## Unit tests (QE §7.1)

- One `describe` per unit. Each `it` names one behaviour in plain words, so a failure reads like a sentence.
- Use `it.each` for a table of inputs. List what the function promises, then probe the edges: empty input, zero, negatives, over the limit, rounding, duplicates, the same input twice.
  - For the Bayesian ranking (task-16): no ratings, one rating, all equal, minimum-votes boundary.
  - For join rules (task-13): open, approval needed, already a member, banned, capacity reached.
- `beforeAll` / `beforeEach` / `afterEach` / `afterAll` are setup and teardown, not tests (QE §7.2). Clean up what a test created, so tests don't depend on their order.

## Flaky tests (QE §4)

A test that fails the same way every time isn't flaky; that's a real result. A flaky test is one that passes and fails on the same code. Usual causes here: waiting on BullMQ jobs, emails reaching Mailpit, and a slower CI machine.

- **Wait for the condition, never for a fixed time.** Poll Mailpit's API until the magic-link email arrives, poll the job or row until its status changes, each with a timeout. Never use `setTimeout(2000)`.
- Raise a timeout only when the wait is legitimate.
- A test that passes on a rerun is still a bug: find the cause.

## AI-written tests are unverified until reviewed (QE §9)

Watch for:

- **Over-mocking.** `prisma.paper.findMany.mockResolvedValue([...])` "proves" a query that never ran. The missing `workspaceId` filter goes unnoticed.
- **APIs that don't exist,** wrong defaults (a missing `page` parameter, an empty cursor), and missing business rules.
- **Assertions that can't fail:** `toBeDefined()` on something that's always defined, or a snapshot of whatever came back.

The workflow:

1. **Acceptance criteria define "correct".** Make each backlog task's criteria explicit and testable before generating tests.
   - Vague: "shows my papers".
   - Explicit: "shows only papers of the caller's workspace; a member of B never sees A's".
2. Have the AI turn the criteria into a test plan, then check the plan against the task: every criterion covered, failure paths included (a 403 for a non-member, a 409 on a stale request, a 429 over the limit).
3. Generate the tests from the approved plan, and check that the assertions match the criteria.
4. **Prove each important test can fail.** Break the code on purpose (drop the `workspaceId` filter, flip a condition) and watch the test go red. If it stays green, it isn't testing what you think.

## Beyond correctness (QE §6)

These run on their own schedule, not on every commit:

- **Security:** privilege escalation (a member calling an admin route, editing another user's achievement), and enumeration (a magic-link request must answer the same whether or not the address exists).
- **Contracts:** the Zod schemas in `@repo/contracts` are the contract. The API validates requests with them, and the web parses responses with them.
- **Load:** before the demo, check that an AI endpoint and the library list hold up under a burst. The rate limits (task-51, task-28) must answer `429`, not `500`.
- **Accessibility:** keyboard navigation and labels. shadcn/Radix give a good base, so don't break it with clickable `div`s.
- **Smoke test after any deploy (QE §3):** load the key pages, sign in, and create then delete a throwaway record where that's safe.

## If the team adds Playwright (QE §2.4, §10)

- Keep browser E2E tests few, covering the demo flows: sign in by magic link, create or join a club, add a paper, ask the paper.
- Use role and label locators (`getByRole('button', { name: 'Join' })`) and web-first assertions (`await expect(locator).toBeVisible()`). These retry, so there are no sleeps.
- Run headless in CI. Set `baseURL` from an environment variable.
- `npx playwright init-agents --loop=claude` adds the Planner, Generator and Healer agents.
  - When the Healer fixes a test, review its diff: it may update locators, but it must never weaken assertions.
  - Tell it when a UI change was intentional.
- Record it in the Decision Log first; it adds a CI job and a dependency.

## Checklist (QE §12)

- [ ] Each test sits at the cheapest level that can see its bug
- [ ] Queries, constraints and tenant filters are tested against real Postgres with uneven seeds
- [ ] Unit tests probe the edges with `it.each`
- [ ] There are no fixed sleeps; tests wait for conditions
- [ ] Every acceptance criterion in the task maps to at least one test
- [ ] The important tests were seen failing once
- [ ] AI-generated tests were reviewed for over-mocking and assertions that can't fail
