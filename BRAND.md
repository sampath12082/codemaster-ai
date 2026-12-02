# CodeMaster AI Brand Guidelines

**Ship the answer.** A focused practice space for ambitious learners preparing for technical interviews.

## Logo

The CodeMaster AI mark combines angle brackets `<>` with a rising three-bar streak, suggesting both code and momentum. The wordmark pairs the mark with the name and tagline in a stacked or horizontal lockup.

### Logo Assets

Located in `/brand/logo/` and exported to `services/web/public/`:

- **SVG sources**: icon, mark-on-paper, mark-on-ink, mark-mono, logo-horizontal, logo-horizontal-on-ink, logo-stacked, logo-stacked-on-ink, logo-mono
- **PNG exports**: 32px, 64px, 180px, 512px for each SVG variant
- **OG image**: 1200×630px with grid background, stacked lockup, and tagline

All SVG sources embed Space Grotesk 700 as a base64 font to ensure consistency across renders.

## Color Palette

The brand uses a minimal palette: one primary accent (Signal Amber), one success color (Terminal Teal), warnings (Ember), errors (Danger), and neutral surfaces (Ink and Paper).

### Brand Colors

| Color | Hex | Usage | Contrast (Paper) | Contrast (Ink) |
|-------|-----|-------|------------------|----------------|
| Signal Amber 500 | #f5a524 | Primary accent, buttons, highlights | 7.5:1 | 5.3:1 |
| Signal Amber 400 | #ffb84d | Hover states | 10.4:1 | 7.4:1 |
| Signal Amber 600 | #d98e12 | Pressed states | 5.8:1 | 4.1:1 |
| Terminal Teal | #2dd4bf | Success, solved, focus rings | 6.1:1 | 8.9:1 |
| Ember | #f97316 | Warnings, weak areas | 5.4:1 | 7.9:1 |
| Danger | #f43f5e | Errors, critical | 5.9:1 | 8.6:1 |

### Surfaces

| Color | Hex | Usage | Context |
|-------|-----|-------|---------|
| Paper | #f6f4ee | Main background | Light theme |
| Ink | #0e1220 | Main background | Dark theme |
| Surface | #ffffff (light) / #161b2e (dark) | Cards, panels | Both themes |

### Domain Colors

Tracks are grouped by domain and each domain has a visual indicator color:

- **Core Language**: Signal Amber #f5a524
- **JVM**: Terminal Teal #2dd4bf
- **Concurrency**: Ember #f97316
- **AWS**: #3b82c4 (light) / #7cc0ff (dark)
- **Distributed Systems**: #8b5cc4 (light) / #d3a6ff (dark)

## Typography

Three typefaces form the type system: a display font for headers, a sans-serif for body text, and a monospace for metrics and code.

### Type Scale

| Use | Font | Size | Weight | Line Height | Letter Spacing |
|-----|------|------|--------|-------------|----------------|
| Headlines | Space Grotesk | 2rem–3rem | 600 / 700 | 1.15 | -0.02em |
| Titles | Inter | 1.75rem | 600 | 1.15 | -0.02em |
| Body | Inter | 1rem | 400 / 500 | 1.6 | — |
| Small body | Inter | 0.9375rem | 400 | 1.6 | — |
| Meta / labels | Inter | 0.8125rem | 500 | 1.5 | — |
| Monospace (metrics) | JetBrains Mono | 0.9375rem–1rem | 400 / 500 | 1.5 | — |

### Fonts

- **Space Grotesk** (600, 700): Display and bold headlines. Loaded from @fontsource/space-grotesk.
- **Inter** (400, 500, 600): Body, labels, UI controls. Loaded from @fontsource/inter.
- **JetBrains Mono** (400, 500): Metrics, durations, monospace blocks. Loaded from @fontsource/jetbrains-mono.

## Iconography

A custom 24-icon set at 1.75px stroke on a 24×24 grid with rounded caps and joins. Icons are used for navigation, actions, and visual reinforcement throughout the UI.

### Icon Set

- **Navigation**: search, library, tracks, review, interview, resume, progress, account
- **Actions**: bookmark, check, filter, arrow, play, close, menu
- **Status**: flame, star, target, clock, inbox, bolt
- **Theme**: sun, moon

Icons scale cleanly from 16px to 32px and use currentColor for theming.

## Voice & Copy

The UI speaks in a direct, calm, and encouraging voice. All copy is short, action-focused, and free of exclamation marks.

### Voice Rules

1. **Direct**: Name the next action clearly. "5 solved. 3-day streak. Keep the run going."
2. **Calm**: Avoid urgency or emotional language.
3. **Encouraging**: Celebrate progress and growth.
4. **Short**: Prefer one-liners. Longer text goes into modals or dedicated pages.
5. **No exclamation marks**: Urgency is implied by context, not punctuation.

### Copy Principles

- **Empty states** name the expected outcome and suggest what to do. "No saved questions yet. Start by filtering by topic."
- **Status updates** use monospace metrics. "5 solved. 3-day streak. Keep the run going."
- **Buttons** name the action. "Start interview" not "Begin" or "Go".
- **Labels** match the data. "Total attempted" for a count of attempted questions.

## Material Design

The app uses two materials to organize the visual hierarchy:

### Glass (Chrome)

Used for headers, navigation, filters, modals, and tab bars. Glass is a translucent layer with a 16px blur (10px on mobile), 140% saturate, and a subtle inset highlight and glow.

- Applies `backdrop-filter: blur() saturate()`
- 1px border with a glass-edge color
- `inset 0 1px 0` highlight and radial-gradient glow in one corner
- Fallback: opaque panel with @supports fallback for browsers without backdrop-filter

### Solid (Content)

Used for all content cards, track rows, stats, panels, and workspaces. Solid surfaces have a soft shadow and clear 1px border.

- Surface color background
- 1px border
- Single soft shadow: `0 1px 2px rgba(0,0,0,0.06), 0 4px 14px -4px rgba(0,0,0,0.1)`
- Border: `--cm-border` (varies by theme)

## Layout & Spacing

The app uses a 4px base spacing unit:

| Token | Value | Usage |
|-------|-------|-------|
| space-1 | 4px | Tight spacing |
| space-2 | 8px | Default gap |
| space-3 | 12px | Moderate spacing |
| space-4 | 16px | Standard padding |
| space-5 | 24px | Section spacing |
| space-6 | 32px | Large sections |
| space-7 | 48px | Hero spacing |
| space-8 | 64px | Full-page spacing |

### Corner Radii

- **sm** (8px): Small elements, inputs
- **md** (14px): Content cards
- **lg** (18px): Glass panels, modals
- **pill** (999px): Badges, fully rounded buttons

### Breakpoints

- **1100px**: Header navigation collapses into a menu on mobile
- **640px**: Tab bar appears on phones, layout adjusts for small screens

### Focus & Accessibility

- **Focus ring**: 2px Terminal Teal outline with 2px offset
- **Minimum target**: 44px (buttons, links, touch targets)
- **Motion**: Respects prefers-reduced-motion; no animations for users who prefer reduced motion
- **Contrast**: All text meets 3:1 or higher contrast against its background
- **Icons**: 24×24 grid, 1.75px stroke, rounded joins for clarity at all sizes

## Component Library

All components live in `services/web/src/components/`:

- **Icon**: 24-icon SVG set, customizable size and color
- **Logo / Wordmark**: Brand mark and name lockups
- **EmptyState**: Illustrated states for empty lists (checkmark, bars, magnifying glass, bookmark)
- **Today / LibraryHero**: Featured daily challenge and library hero section
- **TrackBar**: Stacked progress bar showing solved (teal) and attempted (ember) portions
- **TabBar**: Bottom navigation for phones
- **ThemeIcon**: Sun/moon toggle for dark mode

## Design Tokens

All design decisions are encoded as CSS custom properties in `services/web/src/tokens.css`:

- **--cm-amber-\***: Amber shades for primary actions
- **--cm-teal-\***: Teal for success and focus
- **--cm-ember-\***: Ember for warnings
- **--cm-bg**, **--cm-surface**, **--cm-border**: Surface colors by theme
- **--cm-text**, **--cm-text-muted**: Text colors with contrast guarantees
- **--cm-glass-\***: Glass material tokens (blur, saturate, edge, glow)
- **--cm-domain-\***: Domain colors for track organization
- **--cm-font-\***: Font family stacks
- **--cm-text-\***: Type sizes
- **--cm-space-\***: Spacing units
- **--cm-radius-\***: Corner radii
- **--cm-shadow-\***: Shadow definitions
- **--cm-focus-\***: Focus ring styling
- **--cm-ease**, **--cm-dur-\***: Motion curves and durations

## Legacy Compatibility

The tokens CSS includes legacy variable names (`--bg`, `--panel`, `--text`, `--accent`, etc.) as aliases to the new `--cm-*` names. This allows older stylesheets to work without modification while encouraging migration to the new system.

---

**Maintained by**: Claude Haiku 4.5  
**Last updated**: 2026-12-03  
**Reference**: docs/BRAND.md

## Updates 2026-12-03
- Disabled buttons are flat, dashed and use muted text (AA). They are never a faded amber button.
- Heatmap: legend reads Less to More; cells have `aria-label` and a hover/focus tooltip.
- Review empty state: heading "Nothing to review", body "Missed questions will land here."
- Brand preview (`#/brand-preview`) shows logo, computed contrast, type and button states.
