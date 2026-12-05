# Variation C: The Clubhouse

**Idea:** CedarScholar as a club-first community product, built like a shipped web app (think Discord's server rail, Facebook Groups, Strava clubs, in its own green "cedar" brand). You belong to clubs; papers, sessions and AI answers live inside them.
Real pages, real chrome (logo, search, bell, account menu, rail, tab bar); every link opens a page rendered by id from `js/data.js`, and what you do persists.

## Files (works from file://: relative paths, classic scripts, no fetch, no modules)

- **Pages:** `index` (data-screen `home`), `clubs`, `club?id=`, `library?ws=`, `paper?id=&ws=`, `people`, `profile?id=`, `members?id=`, `login`. Each is a full document with its own title.
- **CSS:** `tokens.css` (shadcn-named tokens, club palette), `base.css` (reset, type), `layout.css` (top bar, rail, tab bar, grids), `components.css` (shadcn-like primitives), `pages.css` (per page).
- **JS:** `data.js` (sample data, accurate AI content), `app.js` (state, shell, icons, dialogs, popovers, search, actions, shared renderers), `pages/*.js` (one per page). **Assets:** `logo.svg`, `favicon.svg` (an open book read as cedar tiers).
- **State:** localStorage `cedarscholar.v2`, in try/catch: workspace, club relations, RSVPs, ratings, connections, requests, roles, notifications, AI quota and saved answers, added papers, theme, sign-in. Founders' answers to your join request arrive after 8 s, so the ladder can be walked. Settings → "Reset data on this device".

## Information architecture

- **Desktop:** sticky top bar (logo, search, Home · Clubs · Papers · People, bell with a dropdown, avatar menu: Profile, Settings, Sign out), plus a workspace rail on the left: Personal, your clubs, the AUB lab, "+ Find a club". The rail updates when you join or leave.
- **Phone:** compact top bar (workspace switcher opens a sheet, search sheet, bell, avatar) and a bottom tab bar.
- **Workspaces are walls:** search, the library and AI answers only see the current workspace. A public paper opened without `ws` opens where you have it; a private draft never does.

## Pages: the UX and psychology moves

- **Home:** "Continue reading" at §3.2 with 40% progress (Zeigarnik, goal gradient); club tiles with what's new; sessions with real "who's going" (true social proof); a finite activity feed that ends with "You're all caught up" (no infinite scroll); "Clubs people you know joined" (social proof from connections only).
- **Clubs:** the fair-score explainer: a drawn chart and a slider that shows how a club's rating moves toward the average as reviews grow (trust signal, the ranking's "why"); filters All / Yours / Open; known members on each card.
- **Club:** the identity colour carries through the page. Join policy shown before you act (open, approval, invite). The join ladder: Join → "You're in" dialog → first steps checklist (endowed progress). Request and invite flows wait for a real answer, and you can cancel them. RSVP with Undo, a star rating with optional sub-scores and Undo. A founder can't rate their own club (blocked, with the reason). One primary button per state (Hick's law, Von Restorff).
- **Library:** keyword and meaning search with highlighted matches; reading lists; index status per paper (indexing, ready, failed with the reason, Retry); add by arXiv, DOI or upload, indexing in the background. Empty state in Personal teaches the first step. No-results state suggests the other search mode.
- **Paper:** reader plus the AI panel: Summary, Plain English, Technical, Gaps & limits, Ask this paper. Every new answer shows its cost first ("1 question · 3 of 20 left"); saved club answers are free and labelled. Labor illusion: steps ("Reading §3.2 Attention…"), then streaming with citations that jump to and highlight the passage. At 0 left the rate limit shows the reset time, the input is disabled, and saved answers still work. Non-featured papers get a summary from their abstract only.
- **People:** filters (field, city, institution, verified) live in the URL; desktop side panel applies at once, the phone sheet shows a live "Show N researchers". Institutions leaderboard with the counting rule stated.
- **Profile:** mutual connections up front; Connect → Pending (Withdraw) → Connected; achievements sorted verified, pending, self-reported, each with who verified it and when (trust signals); Congratulate (reciprocity).
- **Members (founder only):** join requests with the person's message, verified count and mutuals; Approve or Decline with Undo, no confirm dialogs (optimistic UI); inline role change with Undo; member search.
- **Login:** magic link (no password), validation in words, "Check your email" with a 30 s resend timer and "Use a different email".

## Where the states live

Empty: Personal library. No results: library and global search. Blocked: founder rating on Cedar NLP Circle. Non-member: Tripoli Bioinformatics (open) and Diaspora Climate (invite only). Not found: `paper.html?id=lab-draft` from a club. Rate limit: quota starts at 3 of 20. Pending → approved: request to join, then wait.

## Dark patterns avoided

No fake counts or urgency, no confirmshaming, no streaks, no infinite feed, no hidden AI cost, no pre-ticked boxes; leaving a club and declining an invite are one tap; the sign-out and reset are plain.

## shadcn/ui component map

Button, Card, Badge, Avatar (+ stacks), Separator · Dialog and Sheet (native `<dialog>`: bottom sheet on phone, centred from 640px) · Popover and DropdownMenu (HTML popover API: bell, account, "Joined ▾") · Command (top search with grouped results) · Tabs and ToggleGroup (AI modes, people tabs, filter chips) · Input, Textarea, Select, Checkbox, RadioGroup (stars, join options), Slider (fair-score explainer), Label · Progress, Skeleton (indexing, streaming) · Sonner (toasts with Undo) · Tooltip (rail names) · Alert (failed index, rate limit) · Collapsible (`<details>` sub-scores).

## Tokens (paste into globals.css)

`css/tokens.css`: shadcn names (`--background`, `--foreground`, `--card`, `--popover`, `--primary` #1F5D47, `--secondary`, `--muted`, `--accent`, `--border`, `--input`, `--ring`, `--destructive`, `--radius` 0.75rem) with `light-dark()` so dark mode is automatic or set in Settings. Extras: `--verified`, `--verified-soft`, `--warning`, `--ai`, `--ai-soft`, `--ai-border`, `--highlight`, `--star`. Colours follow the shared CedarScholar palette in `../README.md` (one meaning per colour: green = the main action, blue = verified, amber = pending, violet = written by AI, yellow = a cited passage). Club identity colours only fill a club's own marks (avatar, cover, initials). Club palette `.k-sea/.k-cedar/.k-saffron/.k-plum/.k-clay/.k-slate/.k-ink`, each `--k` (white text 4.5:1+), `--k-tint`, `--k-ink`. Font: Manrope.

## What I'd do next

Real auth and data behind the same pages; notifications by email for sessions and approvals; a session page with attendance and notes; club chat threads per paper; real usability tests of the join ladder and the AI cost line with five researchers.
