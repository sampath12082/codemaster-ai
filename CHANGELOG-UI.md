# UI overhaul: changelog

Branch `feat/glass-ui-overhaul`. Scope: the UI layer of `services/web` plus the e2e tests that describe it. No API, data or routing changes. The audit was written from the live site without the source, so each item is marked against what the code actually did.

Status: **done** / **partial** / **already in place** (the code already met it) / **skipped**.

## Audit items

| # | Item | Status | Notes and files |
|---|---|---|---|
| P0-1 | Searchable, grouped skill combobox | **done** | New `components/SearchableSelect.tsx`, `searchableSelect.ts`, `combobox.css`; used in `components/FilterPanel.tsx`. ARIA 1.2 combobox with listbox, `aria-activedescendant`, arrows, Home/End, Enter, Escape, Tab; type-ahead ranked by prefix; grouped by letter; counts kept; zero-count options disabled as before. Same `filters.skill` state and `skill=` query parameter. |
| P0-2 | WCAG AA contrast everywhere | **done** | Measured, see `DESIGN_TOKENS.md`. Axe found 0 contrast failures before and after (the audit's concern was a visual impression). What was really below WCAG was control outlines (1.3:1, now 4.1 to 4.9:1). Chips, helper text, metadata and empty states are 5.1:1 or more. |
| P1-3 | Glass theme with fallback | **done** | New `tokens.css`, `glass.css`; `main.tsx`, `styles.css` (old `:root` blocks removed). Blur on structural surfaces (header, filters, panels, stats, setup form, side list, results, tab bar, modal, track and today cards). Not on the cards of the long library grid, where hundreds of blurred layers would slow scrolling: those use a translucent fill and shadow. `@supports not (backdrop-filter)` turns every glass surface opaque. Print is forced to black on white. |
| P1-4 | Library hierarchy | **done** | `pages/Library.tsx`, `components/Today.tsx`, `library.css`, `glass.css`. Section headings get an accent bar; sort on the left and the view switches grouped (`role="group"`, "View"); the daily challenge is the primary call to action with a "Start today's challenge" button. |
| P1-5a | Larger track rings, Continue, clean title wrap | **done** | `pages/Tracks.tsx`, `components/ProgressRing.tsx`, `tracks.css`. Ring 76px with a thicker stroke; "Continue" cue on a track that is under way (the card is still one link to the track page); titles wrap with `text-wrap: balance`. |
| P1-5b | Heatmap: larger cells, legend, text alternative | **partial** | `components/ProgressPanels.tsx`, `progress.css`. The code already had a legend and a per-cell `aria-label` and `title` with date and count, so those were **already in place** (and tests depend on the labels). Done: cells at least 20px (about 38px on desktop), a stronger empty-cell outline, a larger legend and a visible sentence explaining the shading. |
| P1-6 | Skeleton loaders | **done** | New `components/Skeleton.tsx`; used by Library, Tracks, My progress, Review. Busy region with one screen-reader line; shimmer stops under `prefers-reduced-motion`. |
| P1-7 | Empty states with a next action | **done** | New `components/EmptyState.tsx`; no review items (Browse questions), no interview history, no saved questions (Show all questions), no matches (Clear filters). The original sentences are kept inside each state. |
| P1-8 | Interview form | **done** | `pages/Interview.tsx`, `glass.css`. Five equal columns, helper text at full-strength text colour in a bordered note, large primary "Start interview". |
| P2-9 | Dark-mode icon button | **done** | `App.tsx`, new `components/ThemeIcon.tsx`. 44px icon button, `aria-label="Dark mode"` and `aria-pressed`. Same behaviour and persistence. The label no longer flips between "Dark mode" and "Light mode" (a pressed button keeps one name), so `theme.spec.ts` was updated. |
| P2-10 | Mask the email on the progress page | **done** | New `mask.ts`; `pages/MyProgress.tsx`. Shows `s***2@gmail.com`; the full address is a visually hidden span for screen readers. |
| P2-11 | `:focus-visible` rings, keyboard check | **done** | `glass.css`: 3px outline on every interactive element, plus a halo on fields. Tab order unchanged; checked by `ui-overhaul.spec.ts`. |
| Other | Brand mark | **done** | Gradient mark beside the name (CSS only). |
| Other | Nav targets below 44px | **done** | Nav links, buttons, inputs, selects and the toolbar are 44px or more (tested). |
| Step 4 | Mobile and tablet | **done** | Audited and screenshotted at 390, 768 and 1280, both themes, all routes: no sideways scroll. |

## Tests added or changed

- Vitest: `searchableSelect.test.ts` (19: filtering, ranking, grouping, key handling, markup), `mask.test.ts` (4). Total 429 passed.
- Playwright: `ui-overhaul.spec.ts` (21: the combobox by keyboard and mouse, theme button, masked email, focus rings, 44px targets, skeletons, reduced motion, empty states, Continue cue, calendar legend, axe and sideways-scroll checks for six routes x 2 themes x 3 widths, blur).
- Changed to match the new UI: `library.spec.ts` (skill combobox; exact "Clear"), `library-sections.spec.ts` and `phone-nav.spec.ts` (exact "Clear"), `theme.spec.ts` (pressed state, new dark background `#0b0d1a`).
- Tooling: `e2e/scripts/ui-audit.mjs` (axe and screenshots for every route), `e2e/scripts/contrast.mjs`.

## Known, not part of this change

- `interview-v2.spec.ts` "a finished interview joins the history with a chart and a table" fails identically on a clean `origin/main`. It calls `goto('/#/interview')` twice from the summary page, which does not reload. Not fixed here.
