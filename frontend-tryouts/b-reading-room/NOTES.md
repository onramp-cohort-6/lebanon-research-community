# Variation B: The Reading Room

## The idea

CedarScholar as a reading product first, a network second. You open the site and it hands you back the paper you were reading, at the line you stopped. The reader is a quiet room: the site's chrome steps back, the text is set for long reading, and an AI study partner sits beside the page. It shows what it is reading, streams its answer, and puts a chip after every sentence pointing at the passage it came from. Tap the chip and the passage lights up in the text. People, clubs and verified achievements are there to decide who you read with and whom to trust.

Each state lives on the page where it really happens (see below), and every person, club and paper has its own page, rendered from `js/data.js` by the id in the query string.

Open `index.html` by double-clicking it. It works over `file://`: relative paths, classic `<script src>`, no fetch, no modules. Fonts come from Google Fonts (Inter for the interface, Literata for reading); everything else is local.

## Files

| File                                                                      | What it is                                                                                                                                                        |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.html`                                                              | Today: continue reading, next session, what's new in this workspace, Needs you, the AI quota, your clubs                                                          |
| `login.html`                                                              | Magic-link sign-in: email, then "Check your email" with a 6-digit code fallback, resend timer, different email                                                    |
| `people.html`                                                             | Directory: search, filters (sidebar on desktop, sheet on phone), skeleton while loading, Connect, institutions leaderboard                                        |
| `profile.html?id=`                                                        | A person: verified, pending and self-reported achievements, mutual connections, clubs. `karim-nassar` is his own profile (add achievement, ORCID, completeness)   |
| `clubs.html`                                                              | Your clubs, then every club ranked by fair score, a policy filter, "Why this rank?"                                                                               |
| `club.html?id=`                                                           | A club by role: founder, member, non-member (open, approval, invite only). Session, library, members, rating                                                      |
| `library.html`                                                            | The current workspace's papers: index states, reading lists, Keyword / Meaning search, Add paper. `?ws=` opens a given workspace                                  |
| `paper.html?id=`                                                          | The reader and the AI dock. `#resume` jumps to "You stopped here", `&mode=plain` opens a mode, `&hl=3.5` highlights a section                                     |
| `members.html?id=`                                                        | Join requests (approve, decline, Undo) and the member list with inline roles; read-only for members, closed to non-members                                        |
| `assets/logo.svg`, `assets/favicon.svg`                                   | The brand: a cedar of three tiers rising from an open book, plus the wordmark. Both follow the system colour scheme                                               |
| `css/tokens.css`                                                          | shadcn-named tokens with `light-dark()`; `data-theme` on `<html>` overrides the system                                                                            |
| `css/base.css`, `layout.css`, `components.css`, `pages.css`, `reader.css` | Reset and type; chrome and grids; components; page layouts; the reading room                                                                                      |
| `js/icons.js`                                                             | Lucide-style stroke icons, the verified seal, the brand mark                                                                                                      |
| `js/data.js`                                                              | All sample data, the Attention excerpts and the AI answers                                                                                                        |
| `js/app.js`                                                               | Saved state (localStorage in try/catch), helpers, and the shared chrome: workspace switcher, notifications, avatar menu, settings, global search, toasts, dialogs |
| `js/pages/*.js`                                                           | One script per page                                                                                                                                               |

Ids: people `karim-nassar rima-haddad maya-khoury hadi-saab lea-frem omar-itani nadine-abi-rached`; clubs `beirut-ai diaspora-climate cedar-nlp tripoli-bioinformatics byblos-quantum`; papers `attention arabert bert gpt3 lora lab-draft`. Only `attention` has full sections and AI content. The other papers show their real abstract and their index state as it is (indexed, indexing 38 / 112, failed with Retry, queued).

Every page carries the shell markup and its page structure in the HTML, with its root `<html data-screen="...">` and its own `<title>`. Page scripts fill in the parts that depend on the id, the workspace and saved actions.

## The chrome

- **Desktop (900px and up):** a sticky top bar with the logo, the main nav (Today, Library, Clubs, People), a search field (`/` focuses it) for people, clubs and the papers in this workspace only, the workspace switcher ("Reading in ..."), the notifications bell with its dropdown, and the avatar menu (Profile, Settings, Sign out). Pages use real two- and three-column layouts.
- **Phone:** a compact top bar (mark, search, workspace, bell, avatar) and a bottom tab bar. The workspace switcher opens as a sheet; search opens full screen.
- **Reader:** the site chrome gives way to a thin reading bar (back, mark, contents, text size and theme, Read with AI). It hides as you scroll down and comes back when you scroll up, and the paper's title appears in it once the heading has scrolled away. A hairline progress bar runs along the top. On desktop the contents sit on the left and the AI dock on the right; on phone the dock is a bottom sheet.

## Where each state lives

| State                       | Where                                                                                                                                                                                                                                                       |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Empty library               | Switch to the Personal workspace, then Library                                                                                                                                                                                                              |
| Search with no results      | Library: search "speech" in the Beirut club (the lab's draft never leaks), or any global search with no match. People: a search or filters with no match                                                                                                    |
| Founder's blocked rating    | `club.html?id=cedar-nlp`: "You founded this club, so you can't rate it: that keeps the ranking fair."                                                                                                                                                       |
| Non-member join             | `club.html?id=tripoli-bioinformatics` (open: join at once, Undo). Leave Beirut AI and it asks for approval with a note, then "Request sent" with Cancel. Diaspora Climate is invite only                                                                    |
| Not found in this workspace | `paper.html?id=lab-draft` from a club. It offers to switch to AUB AI & Data Science Lab, where Karim is a member and the draft opens                                                                                                                        |
| AI rate limit               | Karim starts at 3 of 20 questions. Ask 3 (or run 3 modes) and the 4th shows "You've asked 20 questions this hour. You can ask again at HH:00. Saved summaries still open." with the saved ones as buttons. The count resets with the hour, as the copy says |
| Loading                     | People shows a skeleton; the AI shows its reading steps, then streams                                                                                                                                                                                       |
| Index states                | Library and paper pages: Indexed, Indexing 38 / 112 with progress, Indexing failed + Retry, Queued                                                                                                                                                          |
| Assistant signed out (MCP)  | Avatar menu, Settings, Connected assistant: "Sign in again"                                                                                                                                                                                                 |
| Signed out                  | Avatar menu, Sign out: every page sends you to sign in; any 6-digit code signs you back in                                                                                                                                                                  |

Actions persist across pages in localStorage: workspace, connect, join, leave, request, approve and decline, roles, ratings, read notifications, saved AI answers, quota, reading position, text size and theme. Settings has "Clear data on this device" to start again from the sample.

## Psychology and UX moves, and where

- **Zeigarnik, endowed progress:** Today opens on "Continue reading" with the line you stopped at, the percent read and minutes left; the reader marks "You stopped here" and saves your position as you read. Indexing progress, profile completeness on Karim's profile.
- **Labor illusion / operational transparency:** the AI dock shows "Reading §3.2 Attention…" step by step before it streams.
- **Streaming over waiting, skeletons over spinners:** answers stream two words at a time; People loads with a skeleton.
- **Trust signals:** every citation chip opens the passage it came from; verified badges name the institution and the date; "Why this rank?" shows the formula with the club's own numbers.
- **True social proof:** "7 people you know are members", mutual connections with faces, only counts from the data.
- **One clear next step (Hick, Von Restorff):** one primary button per screen (Continue at §3.2, Prepare for Thursday, Connect, Join, Review requests).
- **Optimistic UI + Undo over confirm:** join, leave, connect, approve, decline and role changes apply at once with Undo in the toast. No confirm dialogs.
- **Peak-end:** a streamed answer that lands on "Saved for the club"; "Hadi Saab is now a member"; rating ends on the new fair score.
- **Progressive disclosure:** sub-scores behind "Add detail", three verified achievements then "Show 3 more", filters in a sheet on phone.
- **Reciprocity:** Congratulate on a verified achievement.
- **Familiar patterns (Jakob):** top nav, bottom tab bar, bell dropdown, avatar menu, sheets and cards people know from the apps they already use.

**Never used:** no fake urgency or scarcity; the notification count is calm green, never red, and lists five real events that end with "That's everything from the last 30 days"; no infinite scroll (Today ends with "You're all caught up"); the AI cost is shown wherever AI is offered (dock, Today, Settings); no pre-ticked opt-ins (weekly digest and "ask your institution to verify" start unticked); no confirmshaming (Leave, Decline and Cancel are plain words).

## shadcn/ui mapping

| Here                                                  | shadcn/ui                                          |
| ----------------------------------------------------- | -------------------------------------------------- |
| `.btn` (primary, secondary, outline, ghost, ai)       | Button variants (ai = a custom variant on `--ai`)  |
| `.card`                                               | Card                                               |
| `.badge`                                              | Badge                                              |
| `.av`, `.avstack`                                     | Avatar (+ a stack wrapper)                         |
| `.input`, `.select`, `.textarea`, `.check`            | Input, Select, Textarea, Checkbox + Label          |
| `.tabs`, dock mode tabs                               | Tabs                                               |
| `.seg`                                                | ToggleGroup                                        |
| `.chip` filters                                       | Toggle                                             |
| `.pop` menus (workspace, avatar, contents, text size) | DropdownMenu (radio items for workspace and theme) |
| Notifications panel                                   | Popover                                            |
| Workspace sheet and dialogs on phone                  | Sheet (side="bottom")                              |
| `dialog.dialog`                                       | Dialog                                             |
| `.toast`                                              | Sonner (toast with an action for Undo)             |
| `.progress`                                           | Progress                                           |
| `.sk`                                                 | Skeleton                                           |
| `.alert`                                              | Alert                                              |
| Global search                                         | Command (combobox in a Popover)                    |
| `.sep`, row borders                                   | Separator                                          |
| Stars                                                 | RadioGroup styled as stars                         |

Tokens in `css/tokens.css` use shadcn names (`--background --foreground --card --popover --primary --secondary --muted --accent --destructive --border --input --ring --radius`) plus extras for this variation: `--paper` (the reading surface), `--ai`, `--ai-surface`, `--ai-border` (the study partner's ink), `--highlight` (the cited passage), `--verified`, `--verified-soft`, `--pending`, `--star`. Colours follow the shared CedarScholar palette in `../README.md` (one meaning per colour: green = the main action, blue = verified, amber = pending, violet = written by AI, yellow = a cited passage).

## Accessibility

Real links and buttons, labels on every input, `aria-label` on icon buttons, visible focus rings, Escape and arrow keys in menus, a combobox with `aria-activedescendant` for search, live regions for results, the AI answer and toasts, 44px touch targets on phone, 16px inputs on phone, text contrast of 4.5:1 or more in both themes, and colour never the only signal (Verified has a seal and the word). Reduced motion turns off the stream animation and the highlight sweep.

## Accuracy

The AI content on _Attention Is All You Need_ uses only facts from the paper, each tied to its real section (§3.1, §3.2, §3.2.1, §3.2.2, §3.5, §4, §5, §6, §7). The reader shows short excerpts of those sections. The other papers show sentences from their real abstracts and real arXiv ids. People and their achievements are fictional; no real paper is attributed to a fictional person.
