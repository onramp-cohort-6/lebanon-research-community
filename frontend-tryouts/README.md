# Frontend tryouts

Three UI directions for CedarScholar, built from `PROJECT_CONTEXT.md` so the team can pick the design that `apps/web` is built to. Each one is a static multi-page website (HTML, CSS, JavaScript) with the same pages, the same sample data and the same colour system. They differ in how the product is organised.

Nothing here is part of the app build: no dependencies, no build step.

## How to open them

Open a folder's `index.html` in a browser (double-click it). No install, no server.

|                          | Folder                                         | What it bets on                                  | Strongest                                                                                                                                                             | Weakest                                                    |
| ------------------------ | ---------------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **A · The Network**      | [`a-network/`](a-network/index.html)           | People and trust, like LinkedIn but calmer       | The three achievement levels (verified, pending, self-reported) are unmistakable everywhere. A researcher's profile looks credible at first glance.                   | It feels the most familiar, so it's the least surprising   |
| **B · The Reading Room** | [`b-reading-room/`](b-reading-room/index.html) | The paper and the AI                             | The AI moment: you see what it's reading, the answer streams in, and tapping a citation highlights the passage. A three-part reader on desktop (contents, paper, AI). | Clubs and people feel secondary, and they're half the demo |
| **C · The Clubhouse**    | [`c-clubhouse/`](c-clubhouse/index.html)       | Clubs as the home, replacing the WhatsApp groups | The workspace you're in is always visible (the rail). The fair score shows how much comes from the club's own ratings. Joining goes request, pending, "You're in".    | It's the busiest of the three                              |

Each folder has the same pages: `index.html` (home), `login.html` (magic link), `people.html`, `profile.html`, `clubs.html`, `club.html`, `library.html`, `paper.html` and `members.html`. People, clubs and papers open by id (`club.html?id=beirut-ai`). Actions (connect, join, approve, rate, switch workspace) are kept in the browser, so the site behaves as if it had a backend. Each folder's `NOTES.md` explains its idea, the UX choices per page and how its parts map to shadcn/ui components.

### Where each state from PROJECT_CONTEXT §4.10 lives

| State                            | Where to see it                                                              |
| -------------------------------- | ---------------------------------------------------------------------------- |
| Join a club you're not in        | Tripoli Bioinformatics Circle (open)                                         |
| Rating blocked for the founder   | Cedar NLP Circle                                                             |
| Rating blocked for a non-member  | Any club you haven't joined                                                  |
| Empty library                    | Switch to your Personal workspace                                            |
| Search with no close matches     | Library search, any unusual query                                            |
| Not found in this workspace      | `paper.html?id=lab-draft`, opened from a club                                |
| AI rate limit                    | Ask 3 questions on _Attention Is All You Need_ (the quota starts at 3 of 20) |
| Join requests, approve with Undo | Cedar NLP Circle's members page                                              |

People and achievements are fictional samples. The institutions and the public papers are real, and the AI answers on _Attention Is All You Need_ match the paper.

## The colour system (shared by all three)

**One colour, one meaning.** Users read colour as a signal; if green means "click this" in one place and "verified" in another, they stop trusting it.

| Colour              | Means                                                                 | Never used for   |
| ------------------- | --------------------------------------------------------------------- | ---------------- |
| Cedar green (brand) | The one main action per screen, the active tab, membership, "indexed" | Verification     |
| Sea blue            | Verified, and nothing else                                            | Links or buttons |
| Amber               | Pending, waiting, warnings, rating stars                              | AI               |
| Red                 | Errors and blocked actions                                            | Decoration       |
| Violet              | Written by AI: the AI panel, citation chips                           | Anything else    |
| Yellow highlight    | A passage the AI cited                                                | Anything else    |
| Green-tinted greys  | Everything else, about 90% of the screen                              |                  |

Club identity colours only fill a club's own marks (avatar, cover, initials), never badges or text, so they're never mistaken for a status. Colour is never the only signal: verified keeps its seal and the word, pending its clock.

| Token           | Light                     | Dark                      | Lowest contrast (WCAG)    |
| --------------- | ------------------------- | ------------------------- | ------------------------- |
| Page background | `#F6F7F6`                 | `#0C100F`                 |                           |
| Card            | `#FFFFFF`                 | `#141A18`                 |                           |
| Text            | `#121816`                 | `#E5EAE7`                 | 14.5:1                    |
| Muted text      | `#5A6560`                 | `#9AA5A0`                 | 5.3:1                     |
| Border          | `#E1E5E3`                 | `#29312E`                 |                           |
| Input border    | `#8A9590`                 | `#5E6A65`                 | 3.1:1 (controls need 3:1) |
| Primary         | `#1F5D47`, white text     | `#6CC4A0`, text `#06140E` | 7.7:1                     |
| Primary soft    | `#E4F0EA`, text `#174A38` | `#17271F`, text `#A9E0C7` | 8.7:1                     |
| Verified        | `#2A55A8` on `#EAF0FB`    | `#8CAEF2` on `#15203A`    | 6.2:1                     |
| Pending         | `#875A00` on `#FBF3E2`    | `#E8BC64` on `#2A2212`    | 5.5:1                     |
| Error           | `#B42318` on `#FDECEA`    | `#F2887E` on `#2E1614`    | 5.8:1                     |
| AI              | `#5B45B5` on `#F1EEFB`    | `#B8A9F5` on `#1F1A36`    | 6.2:1                     |
| Cited passage   | `#FCE9A2`                 | `#4A3E1C`                 | 8.6:1                     |

Every text pair passes WCAG AA (4.5:1), and controls pass 3:1, in both themes.

**Dark mode rules:** no pure black or pure white (long reading); surfaces get lighter as they rise (page, card, menu) instead of using shadows; colours get lighter and softer, and the primary button's text flips to dark; tinted backgrounds become deep, quiet versions; the same meaning keeps the same hue in both themes.

**In `apps/web`:** `next-themes` is already a dependency and `globals.css` already has the dark variant. The tokens go into a `:root` block and a `.dark` block (shadcn's convention; these sites use `light-dark()` instead), ideally written in OKLCH like Tailwind v4's defaults. The theme follows the system by default, with System, Light and Dark in the account menu.
