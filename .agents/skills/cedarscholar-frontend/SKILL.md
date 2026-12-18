---
name: cedarscholar-frontend
description: Use when writing or reviewing React components, SWR hooks, forms, page rendering or front-end performance in apps/web (Next.js 16, React 19). Re-render control, data fetching races, optimistic updates, rendering strategy, list keys, code splitting and Core Web Vitals, from the course's Front-End Engineering Handbook (FE).
---

# Front-end engineering (CedarScholar web)

Source: _Front-End Engineering Handbook_ (cited as `FE §n`). The repo's rules come first: `AGENTS.md` → "Next.js (`apps/web`)". In short:

- server components by default
- SWR hooks in `hooks/`
- calls through `lib/api.ts`
- `react-hook-form` + `zodResolver` with schemas from `@repo/contracts`
- shadcn primitives in `components/ui/` are never edited by hand
- lucide icons, no emoji

## Data fetching (FE §5)

- **Server data comes from an SWR hook, never from a hand-written `useEffect` + `useState`.** A manual effect gets caching, retries and above all races wrong.
  - Example race: click paper 1, then paper 2. On a slow network the first response lands last and the page shows paper 1's data under paper 2's title (FE §5.3).
  - SWR stores data per key, so it can't happen. If a manual fetch is truly needed, cancel it in the cleanup (`AbortController`) or ignore stale responses.
- **Key by the resource**, for example `` `/workspaces/${wid}/papers/${pid}` ``, so two components share one request (deduplication), and `mutate(key)` refreshes every user of it.
- **Optimistic updates are for actions that almost always succeed** (follow, connect, mark read, a toggle). Use `mutate(promise, { optimisticData, rollbackOnError: true, revalidate: true })`. When it rolls back, **always toast the error** so the user knows the action didn't happen (FE §5.2).
- **Reproduce races and loading states** with DevTools → Network → "Slow 4G" before calling a list or detail page done.

## Rendering on the server (FE §6)

Pick the most static option that is still fresh enough:

| Page kind                                          | Strategy                       | CedarScholar examples                                     |
| -------------------------------------------------- | ------------------------------ | --------------------------------------------------------- |
| Same for everyone, rarely changes                  | Static (SSG)                   | Marketing and about pages                                 |
| Same for everyone, changes now and then            | ISR: `export const revalidate = 3600` | Public paper catalog, institution pages, leaderboard |
| Per user, or must be current                       | Dynamic / client SWR           | Anything under `app/(authenticated)/`, club pages, notifications |

`revalidate` is in **seconds** (`60` = a minute, `3600` = an hour), not milliseconds.

## Re-renders (FE §3, §4, §7)

- React re-renders a component's children whenever its state changes. That only matters when it costs something, like long lists, charts or the reader.
- `memo` on a child only helps if its props keep the same reference:
  - Pass callbacks through `useCallback` (FE §3.4).
  - Move constant objects and arrays out of the component, or wrap them in `useMemo` (FE §7.1). `options={{ smooth: true }}` is a new object on every render.
- **Use `useMemo` for expensive derivations**, such as filtering or sorting a list on a search query (FE §3.5). Big lists should be filtered and paginated by the API, not in the browser (FE §9.3).
- **Split unrelated context.** A single app-wide context with both `user` and `notifications` re-renders every consumer on every change (FE §7.2).
- **List keys are stable ids from the data** (`key={paper.id}`), never the array index or `Math.random()` (FE §7.3). An index key moves typed text to the wrong row when an item is removed.
- **Never mutate props or state.** Derive new values instead. This is also what the React Compiler needs to optimise a component (FE §4.1).
  - The compiler isn't enabled here (`apps/web/next.config.js`). Turning it on is a team decision; until then, use `memo`/`useCallback`/`useMemo` only where profiling shows a cost.
- **For forms, keep `react-hook-form` + `zodResolver`**, the repo pattern. `useActionState` (FE §4.2) fits only a server-action form, which this app doesn't use; the API is NestJS.

## Load less up front (FE §8)

- Heavy components that aren't visible on first paint load lazily with `next/dynamic` (or `lazy` + `Suspense`): the PDF reader, charts, rich-text editors, admin-only panels.
- Next.js already splits code per route.

## Core Web Vitals (FE §9)

| Metric | Good     | In this app, watch                                                                  |
| ------ | -------- | ----------------------------------------------------------------------------------- |
| LCP    | ≤ 2.5 s  | Paper covers and hero text: give them sizes, and never lazy-load the largest image  |
| INP    | ≤ 200 ms | Search-as-you-type and long lists: debounce, filter on the server, virtualize long lists |
| CLS    | ≤ 0.1    | Reserve space with `width`/`height` or `aspect-ratio`, use skeletons in `loading.tsx`, never insert content above what the user is reading |

Measure with Chrome DevTools → Performance, or PageSpeed Insights on a deployed URL. Check before and after a big change.

Behind Nginx or Cloudflare, make sure assets are served over HTTP/2 or HTTP/3 (FE §2): the DevTools Network "Protocol" column shows `h2` or `h3`.

## Working with AI on the front end (FE §1)

- AI follows the patterns already in the repo, so match the existing hooks, `lib/api.ts` and shadcn components.
- AI-generated components often duplicate one that already exists. Search `components/` before adding a new one, and refactor duplicates into a shared component.
- For an AI review, state the symptom and the flow: "the club library freezes when typing in search; check `LibraryList` for re-renders and unstable props". "Review this" only surfaces nits.

## Checklist (FE quick reference)

- [ ] Server data comes from an SWR hook in `hooks/`, typed from `@repo/contracts`
- [ ] Optimistic updates roll back and toast
- [ ] Fast switching between items was tested on a throttled network
- [ ] List keys are ids; no prop or state is mutated
- [ ] No inline object or array is passed to a memoized child
- [ ] Each route uses the most static strategy that's fresh enough, with `revalidate` in seconds
- [ ] Heavy, off-screen components are lazy-loaded; images have reserved space
