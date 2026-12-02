# CodeMaster AI: UX and performance review

Reviewed on 2026-12-02 against the build on `main` (after PR #69), using real pages in Chromium (desktop 1366 px,
phone 390 px, light and dark) on the same data as the live site: 352 questions (Java 211, AWS 91, Spring Boot 45,
Python 2, SQL Server 2, Engineering management 1). Numbers below were measured locally; the public site adds the
Cloudflare tunnel (about 0.7 s to first byte for a cold asset).

## What is built today

| Area | What a learner gets |
|---|---|
| Sign-in | Register, sign in, **forgot password by email**, silent token renewal, light and dark theme |
| Library | One flat page of question cards, filters (technology, level, format, my status, skill), search by title or skill, status badges |
| Practice page | Split panes (statement and answer, side by side or stacked), question sidebar, previous and next, practice stopwatch, saved drafts in the tab |
| Code editor | CodeMirror: auto-indent, autocomplete (Ctrl+Space), format (Ctrl+Shift+F), indent guides, status bar, compile errors underlined |
| Running code | Run sample tests, run with custom input, submit against hidden tests; results panel with input, your output, expected; compile errors explained |
| Quiz formats | MCQ, multi-select, true/false, fill in the blank, output prediction, with the explanation after submitting |
| Mock interview | Technology, level, number of questions, per-question or whole-round timer, extra time, scored summary |
| After the interview | Report: per-question result, what it probes, concepts, complexity, edge cases, follow-ups, skills shown and missed, **reference solution after a pass** (PR #68) |
| Progress | Solved totals, attempted, streaks, bars by technology and level, recent activity, "Continue" button |

## Measured

| Check | Result | Verdict |
|---|---|---|
| Library cold load (local) | first contentful paint 108 ms, 5 requests, 442 KB transferred | fast today |
| Question list API | **369 KB, 352 questions, ~138 ms**; carries every statement, example and quiz option | grows linearly with content |
| Library page height | **352 cards in the DOM at once, 20,822 px tall** | will not scale to 1,000+ questions, slow on phones |
| JavaScript | app 217 KB (69 KB gzip); editor chunk 485 KB (166 KB gzip) loaded only on a practice page | good split |
| Caching on the public site | HTML `no-cache` (Brotli); hashed assets `max-age=14400` (4 h), not `immutable` | repeat visits revalidate more than needed |
| Accessibility (axe, WCAG A and AA) | **0 violations** on library, practice (code and quiz), interview, progress, sign-in | a strength to protect |
| Search with 352 cards | filters instantly (45 spring matches in 0.3 s) | fine today |
| **Sprint 2 status (finding and starting)** | N2 tracks (74 generated from the concept maps, own lazy chunk, about 27 KB raw, loaded only on Tracks and track pages and on questions opened from a track), N3 library (Continue, Recommended next and New sections, sort, compact list, `/` for search, counts on every option, filters in the address and saved by name), N5 (sidebar and previous or next follow the track the question was opened from, falling back to the library filters), N1 (first-run "Choose your path", shown once, skippable, Escape closes it). N4 (phone navigation) was left for sprint 3 | built, see the sprint 2 pull request |
| JavaScript after sprint 2 | app 253 KB (80 KB gzip, was 217 KB / 69 KB); tracks data 26 KB (7.7 KB gzip) in its own chunk; editor chunk unchanged (483 KB) | the library and tracks code cost about 11 KB gzip on every visit |
| Dark theme contrast | filled buttons use `--accent-fill` (#2563eb, white text 5.2:1) instead of `--accent` (3.1:1) | fixed in `styles.css` |
| Accessibility on the new pages | axe (WCAG A and AA) checks in Playwright on Tracks, track page, library (with and without the path panel, compact list) and onboarding, light and dark | 0 violations required by the specs |
| **Sprint 3 status (motivation and phone)** | M4 bookmarks and private notes (star on cards and the practice page, a note that autosaves, a Saved filter in the library), M2 review queue (missed or flagged questions return after 1, 3, 7 and 14 days) and a daily challenge (same question all day, from the learner's path), M1 progress v2 (weekly goal ring, 12-week activity calendar, mastery by concept from the tracks, weak-area links), N4 phone navigation (bottom tab bar, filters in a slide-up sheet with focus trap and Escape) | built, see the sprint 3 pull request |
| Where sprint 3 data lives | Bookmarks, notes, the review schedule, the daily pick, the weekly goal and the activity log are kept in `localStorage`, one set per learner email, **on this device only** (no backend change, nothing synced between devices). The calendar also uses `firstSolvedAt` and `lastAttemptAt` from the progress API, so a new device still shows past solves | a server copy is the next step if learners want it on more than one device |
| JavaScript after sprint 3 | app 265 KB (84 KB gzip, was 253 KB / 80 KB); My progress 8.2 KB (3.1 KB gzip) and Review 2.4 KB (1.0 KB gzip) are their own lazy chunks; tracks data and editor chunks unchanged | the main bundle grew about 4 KB gzip (storage, review and tab logic, cards) |
| Unit and end-to-end tests after sprint 3 | 354 Vitest tests in 35 files (was 305 in 31); 149 Playwright specs (was 110): bookmarks and notes 7, review and daily challenge 9, progress v2 10, phone navigation 13 | all green |
| Accessibility on the sprint 3 pages | axe (WCAG A and AA), light and dark: library with stars, compact list and Saved view, practice page with a note, Review page (queue and library strip), My progress with data, and the phone layout with the tab bar and the open filters sheet on library, tracks, progress, review and interview; 390 px no sideways scroll on each | 0 violations required by the specs |

## Problems found (evidence in brackets)

1. **The library is a wall.** All technologies are mixed in one grid in no useful order: the first card a new user sees is an
   AWS written-answer question. No "continue", no recommended next, no sort. [library screenshot]
2. **Phone:** the top bar wraps (brand and links on three lines) and the five filters fill the whole first screen before any
   question appears. [phone screenshot]
3. **No guidance for a first-time user.** No "choose your path" (Java, Spring Boot, AWS, interview practice), no tracks
   even though every question now carries concept tags.
4. **Practice sidebar lists all 352 questions** in library order ("0 of 352 done"), not the current technology or track,
   which is discouraging and hard to navigate.
5. **No keyboard shortcut for Run or Submit** (only autocomplete and format shortcuts exist). Hints exist on the server
   but **there is no hint button** in the page.
6. **Quiz answer options are shown in a monospace font** even when they are prose, which reads poorly.
7. **Progress is counts and bars only.** It does not use the concept tags to show mastery or weak areas, has no activity
   calendar, goals, review queue or daily challenge.
8. **Mock interview is a single setup form.** No presets (for example "Java backend, 45 min"), no mixed technologies, no
   resume, no history or score trend, nothing like "practise my weak areas" after the report.
9. **No bookmarks, notes or "review later".** No account page (change password, display name, export or delete data).
10. **Code runs feel slow on Java** (the Docker runner starts a container per run, about 5 s in the browser tests) and show
    only "Running…" with no phases.

## Ideas, ranked by impact for effort

Effort: S under a day, M a few days, L about a week or more.

### Speed (make it feel instant)
| # | Idea | Effort |
|---|---|---|
| P1 | **Light list endpoint** (id, title, technology, level, format, tags, time limit) plus server-side search and filter; full question loaded only when opened. Target under 60 KB for the first screen | M |
| P2 | **Virtualised or paged library**, so only visible cards are in the DOM | M |
| P3 | **Immutable one-year caching** for hashed assets (Cloudflare cache rule), and prefetch the editor chunk when a card is hovered or the page is idle | S |
| P4 | **Stale-while-revalidate cache** of the list in memory or IndexedDB, and prefetch the next question while the learner works | S |
| P5 | **Faster, clearer runs:** keep a warm pool of runner containers, show phases (queued, compiling, running, checking), a cancel button, results per test as they finish. Target Java run under 2 s | L |
| P6 | **Performance budget in CI** (bundle size and Lighthouse checks) so it never regresses silently | S |

### Getting started and finding things
| # | Idea | Effort |
|---|---|---|
| N1 | **First-run "choose your path"** (Java, Spring Boot, AWS, interview prep) and a recommended next question | M |
| N2 | **Tracks from the concept map**, for example "Java: JVM and GC (24 questions)", "AWS: SQS and SNS", each with its own progress ring | M |
| N3 | **Library redesign:** technology tabs, sections (Continue, Recommended, New), sort (unsolved first, difficulty, newest), saved filters, compact list mode, `/` to focus search, counts on every filter | M |
| N4 | **Phone navigation:** bottom tab bar, filters in a slide-up sheet, sticky "Run" and "Submit" bar on the practice page | M |
| N5 | **Sidebar follows the track or filter** the learner came from | S |

### Practice workspace
| # | Idea | Effort |
|---|---|---|
| W1 | **Ctrl+Enter runs, Ctrl+Shift+Enter submits**, and a "?" shortcut cheat-sheet | S |
| W2 | **Hints in the page:** progressive hints already on the server; a "Stuck? Show a hint" button, then the reference solution after a pass (done) | S |
| W3 | **Inline diff of expected versus actual** output, with the failing line highlighted; after a pass show runtime and complexity feedback | M |
| W4 | **Quiz polish:** prose font for options, keys 1 to 4 to choose, "flag for review", instant explanation and a "why the others are wrong" view | S |
| W5 | **Editor settings:** font size, tab size, editor theme, reset to starter, restore my last submission | S |

### Motivation and progress
| # | Idea | Effort |
|---|---|---|
| M1 | **Progress v2:** mastery by concept (from the tags), weak-area suggestions, activity calendar, weekly goal, time spent | L |
| M2 | **Review queue:** spaced repetition of missed and hard questions, and a **daily challenge** | M |
| M3 | **Interview v2:** presets ("Java backend 45 min", "Spring + AWS 60 min"), mixed technologies, pause and resume, interview history with a score trend, "practise my weak areas" and PDF export of the report | L |
| M4 | **Bookmarks, notes and mark for review**, with a "Saved" filter | M |

### Account and trust
| # | Idea | Effort |
|---|---|---|
| A1 | **Account page** (built, `#/account`): change password, display name, sign out everywhere, export or delete my data | M |
| A2 | **Email verification** (not built) and a visible sign-in activity list (built: last 10 sign-ins, short device name and time only) | M |
| A3 | Keep accessibility at zero violations: skip link, focus moved on route change, reduced-motion support, follow the system dark mode by default | S |

## Suggested order

1. **Sprint 1, speed and workspace:** P1, P2, P3, P4 (library speed), W1, W2, W4 (shortcuts, hints, quiz polish).
2. **Sprint 2, finding and starting:** N1, N2, N3, N5 built; N4 (phone navigation) done in sprint 3.
3. **Sprint 3, motivation and phone:** M1, M2, M4, N4 and M3 built (this device only). Interview v2 (M3): four presets, mixed technologies, practise my weak areas, pause and resume that survives a reload, a per-learner interview history with a score trend chart and a table, interview results fed to the review queue and the activity calendar, and a printable report (Download PDF uses the browser's print dialog). Next: a server copy of bookmarks, notes, the review schedule and the interview history.
4. **Then:** P5 (faster runs), A1, A2, P6.

Re-measure after each sprint with the same checks (library load, list size, page height, axe violations) and update the
"Measured" table.
