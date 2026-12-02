# Design tokens

Source: [`services/web/src/tokens.css`](services/web/src/tokens.css). Surfaces and controls that use them: [`glass.css`](services/web/src/glass.css). Light is the default; dark applies under `:root[data-theme='dark']`. Values that do not change between themes are listed once.

## Brand (both themes)

| Token | Value | Used for |
|---|---|---|
| `--cm-brand-600` | `#5b4cf0` | Primary button fill, focus colour (light), progress |
| `--cm-brand-500` | `#7467ff` | Accents, hover borders, nav underline, gradient end |
| `--cm-brand-300` | `#b3aaff` | Link and focus colour in dark mode |
| `--cm-accent-400` | `#22d3b0` | Progress and heatmap fill, secondary highlight |
| `--cm-warn-400` | `#fbbf24` | Warning colour (text in dark mode) |
| `--cm-danger-500` | `#f43f5e` | Decorative danger colour (not used for text on light surfaces: 3.7:1) |

## Colour tokens that change with the theme

| Token | Light | Dark |
|---|---|---|
| `--cm-bg` | `#eef0fb` | `#0b0d1a` |
| `--cm-text` | `#161a33` | `#f1f3ff` |
| `--cm-text-muted` | `#4a5070` | `#aab1d6` |
| `--cm-glass-bg` | `rgba(255,255,255,.62)` | `rgba(255,255,255,.06)` |
| `--cm-glass-bg-strong` | `rgba(255,255,255,.82)` | `rgba(20,24,46,.78)` |
| `--cm-glass-border` | `rgba(255,255,255,.55)` | `rgba(255,255,255,.15)` |
| `--cm-glass-edge` | `rgba(22,26,51,.08)` | `rgba(0,0,0,.4)` |
| `--cm-link` (text and links) | `#4438d2` | `#b3aaff` |
| `--cm-ok-text` | `#0f6b3c` | `#22d3b0` |
| `--cm-warn-text` | `#8a5a00` | `#fbbf24` |
| `--cm-bad-text` | `#b3203a` | `#ff8da1` |
| `--cm-border` (cards, dividers) | `rgba(22,26,51,.14)` | `rgba(255,255,255,.15)` |
| `--cm-border-strong` (inputs, buttons) | `#6f7696` | `#8189b4` |
| `--cm-chip` | `rgba(116,103,255,.12)` | `rgba(116,103,255,.2)` |
| `--cm-chip-border` | `rgba(91,76,240,.3)` | `rgba(179,170,255,.4)` |
| `--cm-code-bg` | `#f1f2fb` | `#080a15` |
| `--cm-solid-panel` (no-blur fallback, popups) | `#fbfbfe` | `#14182e` |
| `--cm-skeleton-a` / `-b` | `rgba(22,26,51,.06)` / `.14` | `rgba(255,255,255,.04)` / `.12` |
| `--cm-focus` | `#5b4cf0` | `#b3aaff` |
| `--cm-focus-ring` | `0 0 0 3px rgba(116,103,255,.45)` | `0 0 0 3px rgba(179,170,255,.5)` |
| `--cm-shadow-1` | `0 1px 2px rgba(22,26,51,.06), 0 2px 8px rgba(22,26,51,.05)` | `0 1px 2px rgba(0,0,0,.4)` |
| `--cm-shadow-2` | `0 8px 24px -8px rgba(22,26,51,.14), 0 2px 6px rgba(22,26,51,.05)` | `0 10px 30px -10px rgba(0,0,0,.6)` |
| `--cm-shadow-3` | `0 24px 48px -16px rgba(91,76,240,.28), 0 4px 12px rgba(22,26,51,.08)` | `0 30px 60px -20px rgba(116,103,255,.35)` |
| `--cm-bg-mesh` | three radial gradients (brand .28, accent .22, brand .16) | the same three at .32, .20, .18 |

The text colours `--cm-link`, `--cm-ok-text`, `--cm-warn-text` and `--cm-bad-text` differ from the brand fills on purpose: the fills are for backgrounds and decoration, the text colours are the ones checked for contrast.

## Blur, type, spacing, radii, motion (both themes)

| Group | Tokens |
|---|---|
| Blur | `--cm-glass-blur: 16px` (panels), `--cm-glass-blur-sm: 10px` (chips, inputs), `--cm-glass-saturate: 140%` |
| Type | `--cm-text-xs .8125rem`, `-sm .9375rem`, `-base 1rem`, `-lg 1.1875rem`, `-xl 1.4375rem`, `-2xl 1.75rem`, `-3xl clamp(2rem, 1.4rem + 2.2vw, 3rem)`; `--cm-leading-tight 1.2`, `--cm-leading-body 1.6`; `--cm-font-sans`, `--cm-font-mono` |
| Spacing | `--cm-space-1` 4, `-2` 8, `-3` 12, `-4` 16, `-5` 24, `-6` 32, `-7` 48, `-8` 64 (px) |
| Radii | `--cm-radius-sm 10px`, `-md 16px`, `-lg 22px`, `-pill 999px` |
| Motion | `--cm-ease: cubic-bezier(.2,.7,.2,1)`, `--cm-dur-fast 150ms`, `--cm-dur-base 220ms` |
| Touch | `--cm-target: 44px` (minimum height of anything tapped) |

On screens up to 640px wide `--cm-glass-blur` drops to 12px.

## Legacy aliases

Older stylesheets use short names. They now point at the tokens, so they follow the theme: `--bg` = `--cm-bg`, `--panel` = `--cm-glass-bg-strong`, `--line` = `--cm-border`, `--text` = `--cm-text`, `--muted` = `--cm-text-muted`, `--accent` = `--cm-link`, `--accent-fill` = `--cm-brand-600`, `--ok`/`--warn`/`--bad` = the `-text` tokens, `--chip` = `--cm-chip`, `--code-bg` = `--cm-code-bg`.

## Measured contrast

From `node e2e/scripts/contrast.mjs`. A translucent surface is composited over the page background and over the brightest part of the mesh, and the lower ratio is shown. "Before" is the previous theme's values.

| Pair | Needs | Before (light) | After (light) | Before (dark) | After (dark) |
|---|---|---|---|---|---|
| Body text on panel | 4.5:1 | 16.47 | 15.79 | 14.31 | 14.95 |
| Muted / helper / metadata text on panel | 4.5:1 | 6.22 | 7.26 | 6.83 | 7.84 |
| Muted text on card (lighter glass) | 4.5:1 | 6.22 | 6.69 | 6.83 | 5.13 |
| Muted text directly on page | 4.5:1 | 5.80 | 5.02 | 7.42 | 6.14 |
| Link / accent text on panel | 4.5:1 | 5.82 | 7.08 | 5.40 | 7.95 |
| Link text directly on page | 4.5:1 | 5.43 | 4.89 | 5.87 | 6.23 |
| Text on chip / preset | 4.5:1 | 14.19 | 13.74 | 12.10 | 11.69 |
| Muted text on chip | 4.5:1 | 5.36 | 6.32 | 5.78 | 6.13 |
| Success text on panel | 4.5:1 | 5.39 | 6.09 | 7.29 | 8.66 |
| Warning text on panel | 4.5:1 | 5.93 | 5.48 | 9.85 | 9.90 |
| Error text on panel | 4.5:1 | 5.61 | 6.10 | 6.26 | 7.53 |
| Input and button outline (UI component) | 3:1 | **1.37** | 4.12 | **1.30** | 4.85 |
| White text on primary button (lighter gradient end) | 4.5:1 | 5.82 | 5.62 | 5.17 | 5.62 |

Every text pair passes before and after. The real gain is the control outline: input and button borders were about 1.3:1 against the surface (below the 3:1 WCAG asks for UI components) and are now 4.1:1 or more. A first draft of the light-mode link colour (`#5b4cf0`) measured 3.59:1 against the brightest mesh glow; it was darkened to `#4438d2` (4.89:1).
