# Deploy record

## Method (discovered)
No CI config and no staging. Production is `vite preview` (port 5173, PID seen as `node ... vite preview --host --port 5173`) serving `c:\Users\sampa\codemaster-ai\services\web\dist` on the owner's PC, published through a Cloudflare tunnel (`services/core-api/publish-codemaster.ps1`). The API runs separately on 8081. Deploy = build the web app, put the build in that `dist` folder. Hashed assets are cached for a year; `index.html` is `no-cache`, so no restart is needed.

## Step 0: what was live
- Before: no build stamp. Bundle `index-CyaMydQz.js`, built 2026-12-03 02:45 from the main checkout at `d847732` plus an untracked `services/web/public/`. This is inferred, not stamped.
- `feat/brand-overhaul` was at `4b955e1`, diverged from main (it lacked the brand preview page; main lacked the 16px favicon link and the review fix). I merged main into the branch (`dd93842`) before any new work.

## This deploy
- Staging: the same build served on port 5190 against the throwaway e2e API; all checks run there first.
- Built from `373cbc7` (branch head at build time). Stamp in the page: `<meta name="build-commit" content="373cbc7d0055">`.
- Rollback point: the previous `dist` copy (bundle `index-CyaMydQz.js`, main `d847732`). Old hashed assets were left in `dist`, so restoring the old `index.html` is enough to roll back.
- Commits after the build (this file, live evidence) change docs only.

## Live verification (https://codemaster.chaitrasmicrogreens.com/, commit 373cbc7d0055)
| Check | Result |
|---|---|
| Served commit | `373cbc7d0055` |
| Icons, manifest, OG image | favicon.svg, favicon-32.png, apple-touch-icon.png, icon-512.png, og-image.png, manifest.webmanifest all 200 with correct types |
| axe, 72 pages (12 routes x 2 themes x 390/768/1280) | 0 violations of any impact; no sideways scroll (`screenshots/axe-live.json`) |
| Contrast | 14,092 text nodes, 0 failing |
| Focus rings | 776 tab stops, 0 bad |
| Console | 0 errors or page errors on 10 routes |
| Combobox, heatmap, CLS, glass fallback, phone drawer | all passed (`screenshots/verify-live.json`) |

No check failed, so no rollback. The live run registered one throwaway `ui.audit.*` and one `ui.verify.*` learner (`@example.com`) on production.

## Not verified
- The Playwright e2e suite was not run (ports shared with another session). Specs were updated to the new copy.
- Glass fallback was tested by forcing the fallback CSS, not in a browser without `backdrop-filter`.
