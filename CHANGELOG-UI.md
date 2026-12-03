# UI changelog: brand overhaul grading pass (2026-12-03)

Evidence comes from `e2e/scripts/ui-verify.mjs` (contrast on the composited background, focus rings, combobox, heatmap, console, layout shift, glass fallback, drawer) and `e2e/scripts/ui-audit.mjs` (axe, 12 routes x 2 themes x 390/768/1280 = 72 pages, with screenshots in `screenshots/after/`). Raw results: `screenshots/verify-local.json`, `screenshots/axe-after.json`. Live results are in `DEPLOY.md`.

| Row | Before | After | Status | Files | Evidence |
|---|---|---|---|---|---|
| Logo | B | A | The header mark was already bracket-and-bars (`Logo.tsx`). SVG sources and PNGs at 32/64/180/512 are in `brand/`. Brand preview now shows the real marks. | `pages/BrandPreview.tsx` | Preview screenshots |
| Favicon | D | A | Served `/favicon.svg` is Signal Amber on Ink (no `#C6613F` anywhere in source or build). `public/` was untracked in git, so a clean checkout could not ship it. It is now committed, with a manifest. | `public/*`, `index.html` | `brandUi.test.ts` |
| Palette | B+ | A | No copper or violet in source. The audit scans computed colours on every route. | `ui-audit.mjs` | 0 off-palette nodes |
| Typography | A- | A | 15px body and 13px meta minimum. Fixed 12px ring labels. Brand preview 10px/12px text now 13px+. | `brand.css`, `BrandPreview.tsx` | audit `minText` >= 13 |
| Glass material | B- | A | Glow widened to 640x320 so the 12% amber or teal corner reads on header, sidebar and dialogs. | `tokens.css` | 0 failing text pairs on glass |
| Review empty state | D | A | Heading "Nothing to review", body "Missed questions will land here.", action "Browse questions". | `copy.ts`, tests | `brandUi.test.ts`, `copy.test.ts` |
| Voice and copy | B+ | A | "Solved. Next: Reverse a String." exists in `copy.solve.solvedNext` and is used in `Problem.tsx`. All copy in `copy.ts`. | none | `copy.test.ts` |
| Layout and hierarchy | B+ | A | No change; no check failed. | none | |
| Blinking cursor | B | A | Cursor animation sits inside `prefers-reduced-motion: no-preference`; reduced-motion block disables it (`brand.css`). | none | CSS review |
| Brand preview page | A- | A | Rewritten: logo on Paper and Ink, computed contrast ratios (the old page had typed numbers that were wrong), typography, buttons with pinned hover/active/focus/disabled. Still not in the nav. | `BrandPreview.tsx`, `contrast.ts`, `brand.css` | axe 0, `contrast.test.ts` |
| Skill combobox | A- | A | Verified: ArrowDown opens, active descendant, Escape closes and keeps focus on the combobox, Enter selects, Tab moves on, role/aria wiring, "No skill matches" state. | none | `verify-local.json` |
| Heatmap legend | C+ | A | "Less ... More" with the same cell colours. | `ProgressPanels.tsx` | `brandUi.test.ts` |
| Heatmap cell names | B | A | `aria-label` per cell, tooltip on hover and keyboard focus, one tab stop with arrow-key movement. | `ProgressPanels.tsx`, `progress.css` | verify heatmap block |
| Skeleton loaders | NV | A | Already on library, tracks, progress, review; `aria-busy`. Measured on a 400 kbps / 400 ms network: layout shift 0.001 (library), 0.002 (tracks), 0 (progress). | none | verify cls |
| Focus rings | NV | A | 776 tab stops across 10 routes in both themes: all >= 2px, offset >= 2px, >= 3:1. | none | verify focus |
| Glass fallback | NV | A | `@supports not (backdrop-filter)` rule present. With it forced on, 497 text nodes per theme pass AA. Real blur-off browsers not tested. | none | verify glassFallback |
| Contrast | B+ | A | 14,092 text nodes, 0 below 4.5:1 (3:1 large). Fixed "AI" wordmark on fixed tiles and the aria-disabled hint button. | `brand.css` | verify contrast |
| axe | NV | A | 0 violations of any impact on 72 pages. | `ui-audit.mjs` | `axe-after.json` |
| Save name button | NV | A | Disabled is now flat, dashed, muted AA text (not a faded amber button). Applies to `:disabled` and `aria-disabled`. | `brand.css` | verify contrast |
| Mobile and tablet | NV | A | No sideways scroll at 390/768/1280. 44px targets: text-link buttons, back links, sidebar toggle, choices. Phone filter drawer has a 44px toggle, opens, closes on Escape, returns focus. | `brand.css` | audit, verify drawer |
| Console | C | A | 0 console or page errors on 10 routes in a fresh headless profile with no extensions, so the "Could not establish connection" errors came from a browser extension. Not reproducible from the app. | none | verify console |

## Also changed
- Build stamp: `index.html` carries `<meta name="build-commit">` so a deploy can be verified from outside.
- `e2e/scripts/contrast.mjs` removed (it still used the old violet palette); `ui-verify.mjs` replaces it.
- Playwright specs updated to the new copy ("Less", review empty state). They were not run (see `DEPLOY.md`).

## Known limits
- Native `<input type=radio|checkbox>` boxes are 20px; their label rows are 44px.
- No new dependencies.
