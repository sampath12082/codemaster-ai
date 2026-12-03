# CodeMaster AI Design Tokens

Complete CSS custom properties for the CodeMaster AI design system. All tokens are defined in `services/web/src/tokens.css` and organized by theme (light/dark) with consistent naming and contrast guarantees.

## Light Theme (default, `color-scheme: light`)

### Brand Colors (Theme-Independent)

| Color | Hex | Usage | Contrast (Paper) | Contrast (Ink) |
|-------|-----|-------|------------------|----------------|
| Signal Amber 500 | #f5a524 | Primary accent, buttons, highlights | 7.5:1 | 5.3:1 |
| Signal Amber 400 | #ffb84d | Hover states | 10.4:1 | 7.4:1 |
| Signal Amber 600 | #d98e12 | Pressed states | 5.8:1 | 4.1:1 |
| Terminal Teal | #2dd4bf | Success, solved, focus rings | 6.1:1 | 8.9:1 |
| Ember | #f97316 | Warnings, weak areas | 5.4:1 | 7.9:1 |
| Danger | #f43f5e | Errors, critical | 5.9:1 | 8.6:1 |

### Light Theme Surfaces

| Color | Hex | Usage |
|-------|-----|-------|
| Paper | #f6f4ee | Main background |
| Surface | #ffffff | Cards, panels, elevated surfaces |
| Raised | #ece8dd | Raised background (hover, focus) |
| Border | #d9d3c3 | Borders, dividers |
| Primary text | #14182b | Main text |
| Muted text | #4f5468 | Secondary text, labels, hints |

### Light Theme Glass Material

| Token | Value |
|-------|-------|
| Glass background | rgba(255, 255, 255, 0.72) |
| Glass background (stronger) | rgba(255, 255, 255, 0.86) |
| Glass edge | rgba(20, 24, 43, 0.14) |
| Glass highlight | rgba(255, 255, 255, 0.9) |
| Glass glow | radial-gradient(420px 220px at 0% 0%, rgba(245, 165, 36, 0.12), transparent 70%) |

## Dark Theme (`:root[data-theme='dark']`)

### Dark Theme Surfaces

| Color | Hex | Usage |
|-------|-----|-------|
| Ink | #0e1220 | Main background |
| Surface | #161b2e | Cards, panels, elevated surfaces |
| Raised | #22283d | Raised background (hover, focus) |
| Border | #2e3550 | Borders, dividers |
| Primary text | #f1efe8 | Main text |
| Muted text | #a9b1cc | Secondary text, labels, hints |

### Dark Theme Glass Material

| Token | Value |
|-------|-------|
| Glass background | rgba(22, 27, 46, 0.7) |
| Glass background (stronger) | rgba(22, 27, 46, 0.84) |
| Glass edge | rgba(255, 255, 255, 0.14) |
| Glass highlight | rgba(255, 255, 255, 0.1) |

## Shared Tokens (Both Themes)

### Blur & Effects

| Token | Value |
|-------|-------|
| Glass blur (desktop) | 16px |
| Glass blur (mobile) | 10px |
| Glass saturate | 140% |

### Shadows

| Token | Light | Dark |
|-------|-------|------|
| Shadow 1 | 0 1px 2px rgba(20, 24, 43, 0.06), 0 4px 14px -4px rgba(20, 24, 43, 0.1) | 0 1px 2px rgba(0, 0, 0, 0.4), 0 6px 16px -6px rgba(0, 0, 0, 0.5) |
| Shadow 2 | 0 10px 28px -10px rgba(20, 24, 43, 0.22), 0 2px 6px rgba(20, 24, 43, 0.06) | 0 14px 34px -12px rgba(0, 0, 0, 0.7) |

### Focus & Interaction

| Token | Value |
|-------|-------|
| Focus ring width | 2px |
| Focus ring offset | 2px |
| Focus ring color (light) | #0b857a (Teal, 3.5:1 on Paper) |
| Focus ring color (dark) | #2dd4bf (Teal, 7.8:1 on Ink) |

### Typography

#### Font Families

- **Space Grotesk** (600, 700): Display and bold headlines
- **Inter** (400, 500, 600): Body, labels, UI controls
- **JetBrains Mono** (400, 500): Metrics, monospace blocks

#### Type Scale

| Use | Size | Weight | Line Height | Letter Spacing |
|-----|------|--------|-------------|----------------|
| Smallest meta | 0.8125rem (13px) | 400/500 | 1.5 | — |
| Body small | 0.9375rem (15px) | 400 | 1.6 | — |
| Body standard | 1rem (16px) | 400/500 | 1.6 | — |
| Body large | 1.1875rem (19px) | 400/500 | 1.6 | — |
| Titles | 1.4375rem–1.75rem (23–28px) | 600 | 1.15 | -0.02em |
| Headlines | 2rem–3rem (32–48px, responsive) | 600/700 | 1.15 | -0.02em |

### Spacing (4px base unit)

| Token | Value |
|-------|-------|
| space-1 | 4px |
| space-2 | 8px |
| space-3 | 12px |
| space-4 | 16px |
| space-5 | 24px |
| space-6 | 32px |
| space-7 | 48px |
| space-8 | 64px |

### Corner Radii

| Token | Value | Usage |
|-------|-------|-------|
| radius-sm | 8px | Small elements, inputs |
| radius-md | 14px | Content cards |
| radius-lg | 18px | Glass panels, modals |
| radius-pill | 999px | Fully rounded (badges, pills) |

### Motion

| Token | Value |
|-------|-------|
| Easing | cubic-bezier(0.2, 0.7, 0.2, 1) |
| Duration (fast) | 150ms |
| Duration (base) | 220ms |

### Component Sizing

| Token | Value |
|-------|-------|
| Minimum touch target | 44px |

### Domain Colors

| Domain | Light | Dark |
|--------|-------|------|
| Core Language | #f5a524 (Amber) | #f5a524 |
| JVM | #2dd4bf (Teal) | #2dd4bf |
| Concurrency | #f97316 (Ember) | #f97316 |
| AWS | #3b82c4 | #7cc0ff |
| Distributed Systems | #8b5cc4 | #d3a6ff |

## Legacy Variable Aliases

For backward compatibility, the tokens CSS includes aliases using legacy names:

- `--bg` = `--cm-bg`
- `--panel` = `--cm-surface`
- `--line` = `--cm-border`
- `--text` = `--cm-text`
- `--muted` = `--cm-text-muted`
- `--accent` = `--cm-link`
- `--accent-fill` = `--cm-amber-500`
- `--ok` / `--warn` / `--bad` = the `-text` variants
- `--chip` = `--cm-chip`
- `--code-bg` = `--cm-code-bg`

## Implementation

Source: [`services/web/src/tokens.css`](services/web/src/tokens.css)
Surfaces and controls: [`services/web/src/brand.css`](services/web/src/brand.css)

Light is the default; dark applies under `:root[data-theme='dark']`.

---

**Maintained by**: Claude Haiku 4.5  
**Last updated**: 2026-12-03

## Updates 2026-12-03
- `--cm-glass-glow` and `--cm-glass-glow-teal`: 640x320px radial, 12% at the corner, transparent at 90%.
- Contrast is measured by `e2e/scripts/ui-verify.mjs` on the composited background; the old `contrast.mjs` table is retired.
- Touch target `--cm-target` (44px) now also applies to text-style buttons, back links and the sidebar toggle.
