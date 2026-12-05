# Variation A, The Network: notes

**The idea.** CedarScholar as a professional network where credibility is the currency. People come first, every claim shows who stands behind it (Verified, Waiting, Self-reported), and the feed is finite: it ends with "You're all caught up".

This is a real multi-page website, not a prototype. Open `index.html` by double-clicking: it runs from file:// with relative paths, classic scripts and no fetch. Actions persist in localStorage (key `cedarscholar.v1`), so the site stays consistent across pages. To start over, clear site data.

## Files

- Pages: `index.html` (home), `login.html`, `people.html`, `profile.html?id=`, `clubs.html`, `club.html?id=`, `library.html` (`?ws=` switches workspace), `paper.html?id=` (`&ws=`), `members.html?id=`. Each page holds its own shell and page structure; its root `<main>` carries `data-screen`.
- `assets/logo.svg`, `assets/favicon.svg`: the cedar mark (three tiers over a wave for the coast) and the wordmark. The header inlines the same SVG.
- `css/tokens.css` (shadcn-named tokens via `light-dark()`, `data-theme` overrides), `base.css` (reset, type, helpers), `layout.css` (app bar, tab bar, 1128 px grid), `components.css` (one block per shadcn component), `pages.css` (page parts).
- `js/icons.js` (Lucide paths), `js/data.js` (all sample data, by id), `js/app.js` (state, shell, menus, search, notifications, workspaces, settings, dialogs, toasts, trust renderers), `js/pages/*.js` (one per page).

## Information architecture

- Desktop: sticky top bar with logo, search (people, clubs, and papers in the current workspace only), Home / People / Clubs / Library, the workspace switcher, a notifications bell with a dropdown, and the avatar menu (Profile, Settings, Sign out). Pages use a centred 1128 px grid: identity card, main column, sidebar.
- Phone: a compact top bar (mark, workspace chip, search, bell) and a bottom tab bar (Home, People, Clubs, Library, Me). Menus become bottom sheets.
- Ids: people `karim-nassar rima-haddad maya-khoury hadi-saab lea-frem omar-itani nadine-abi-rached`; clubs `beirut-ai diaspora-climate cedar-nlp tripoli-bioinformatics byblos-quantum`; papers `attention arabert bert gpt3 lora lab-draft`.

## States, where they really happen

- Empty library: switch to Personal. Search with no results: the top search or the library search. Feed end: home.
- Blocked rating: `club.html?id=cedar-nlp` (founder). Join to rate: any club Karim isn't in.
- Joining by policy: Tripoli and Byblos are open (Join, Undo). Diaspora is invite only. For the approval sheet, leave Beirut AI, then Request to join, write a message, and the button turns to Request sent with Cancel.
- Not found in this workspace: `paper.html?id=lab-draft` from a club. Switch to the AUB lab and the draft opens.
- AI rate limit: Karim starts at 3 of 20. Three answered questions (or new modes) reach "You've asked 20 questions this hour". The reset time is real (it resets after it passes).
- Indexing: GPT-3 at 38 / 112; LoRA failed with Retry, which reads the scanned pages and finishes in about 9 s.
- Signed out: Sign out from the avatar menu or Me tab; every page then sends you to sign in. Sign-in is a magic link, with a 6-digit code as the fallback (any 6 digits).

## Psychology and UX moves (and where)

- Jakob's law: LinkedIn-like grammar (top bar, identity card, Connect, avatar stacks, bottom tabs), in CedarScholar's own cedar and sea-blue palette.
- Trust signals: every achievement says who verified it and when (blue seal), what is waiting (amber, dashed), or that it is self-reported (grey). The profile opens with a three-count summary. "How verification works" is one tap away.
- True social proof: mutual connections with faces and names, "7 people you know are members", the founder's verified count. Only counts from the data.
- Finite feed (anti infinite scroll): "Since you were last here" counts its updates and ends with "You're all caught up".
- Zeigarnik and goal gradient: "Continue reading" at 40%, the profile strength card (4 of 5, add ORCID), indexing progress.
- One clear next step (Hick, Von Restorff): one primary button per card or screen.
- Reciprocity: Congratulate on a verified grant; Accept or Ignore a connection.
- Optimistic UI with Undo, no confirm dialogs: connect, withdraw, join, leave, rate, approve, decline, role change, add paper.
- Labour illusion: the AI shows "Reading §3.2.1 Scaled Dot-Product Attention…" before streaming, then "Read §3.1, §3.2.1…".
- Peak-end: a cited answer whose chips scroll to and highlight the passage; "Lea Frem is now a member" after approving.
- Progressive disclosure: rating sub-scores, "Show all 6 verified", the fair-score calculation in "Why 4.60?".
- Honest AI cost: the quota is always visible; a new answer says it uses 1 question, saved ones say "no AI question used", and questions the paper can't answer are free.
- Privacy made visible: the workspace is always in the top bar; library, AI panel and search say they cover this workspace only.
- Never used: fake urgency, confirmshaming, red badges (the bell count is cedar green and clears when opened), pre-ticked opt-ins (the email digest is off), hidden AI cost.

## shadcn/ui mapping

Button (primary, outline, ghost, secondary, icon), Card, Badge, Avatar, Input, Textarea, Select, Label, Switch (digest), Checkbox, Tabs (library add, people phone tabs, AI modes), ToggleGroup (Keyword / Meaning, theme), DropdownMenu (workspaces, notifications, account) that becomes a Sheet on phone, Dialog (join request, add paper, settings, why this rank, ORCID, add achievement), Sonner toasts with Undo, Progress, Skeleton (first paint), Alert (blocked and error states), Separator, Collapsible (rating detail). Icons are lucide-react names.

## Tokens

`--background --foreground --card --popover --primary --secondary --muted --muted-foreground --accent --border --input --ring --destructive --radius`, plus `--verified --verified-soft --pending --pending-soft --ai --ai-soft --ai-border --star --highlight --link --cover`. Colours follow the shared CedarScholar palette in `../README.md` (one meaning per colour: green = the main action, blue = verified, amber = pending, violet = written by AI, yellow = a cited passage). Fonts: IBM Plex Sans (UI), Source Serif 4 (paper text and titles), IBM Plex Mono (ids, citations).

## Next

Real routes in Next.js (`/people/[id]`, `/clubs/[id]`, `/w/[ws]/papers/[id]`), server state instead of localStorage, a real ORCID sign-in, and keyboard arrow navigation inside the menus.
