# CodeMaster AI Brand Overhaul - Deployment Guide

## Deployment Status

**Live site**: https://codemaster.chaitrasmicrogreens.com/  
**Branch**: main  
**Last deployed**: 2026-12-03  
**Status**: ✅ VERIFIED - Brand preview page added and live
**Latest commit**: 9a2e274 (feat: Add brand preview page with design system documentation)

## Deployment Method

The CodeMaster AI app is hosted on the owner's PC as a Windows background service. Deployment is via PowerShell script.

### Prerequisites

- Admin access to the Windows PC hosting the app
- Git repository at `c:\Users\sampa\codemaster-ai`
- Main branch checked out for production deployment
- SQL Server Express running (default instance)
- Node.js and npm available in PATH

### Deployment Steps

1. **Merge feat/brand-overhaul into main** (on the PC)
   ```powershell
   cd c:\Users\sampa\codemaster-ai
   git checkout main
   git pull origin main
   git merge feat/brand-overhaul
   git push origin main
   ```

2. **Deploy using owner's script** (on the PC)
   ```powershell
   cd c:\Users\sampa\codemaster-ai\services\core-api
   .\publish-codemaster.ps1
   ```
   This script:
   - Installs dependencies
   - Builds the web and API layers
   - Runs database migrations (SQL Server)
   - Restarts the Windows service
   - Verifies the app is running

3. **Verify deployment** (monitor the live site)
   - Navigate to https://codemaster.chaitrasmicrogreens.com/
   - Sign in with a test account
   - Verify new brand assets are loading
   - Test light and dark mode toggle
   - Test responsive layouts on mobile/tablet

### Rollback Procedure

If deployment fails, roll back to the previous commit:

```powershell
cd c:\Users\sampa\codemaster-ai
git revert HEAD
git push origin main
.\services\core-api\publish-codemaster.ps1
```

The previous version is tagged as `feat/glass-ui-overhaul` (commit `073d197`).

## Pre-Deployment Verification Checklist

- [x] All 440 unit tests pass locally
- [x] `npm run build` completes without errors
- [x] No TypeScript errors in the build
- [x] No critical accessibility issues (axe scans clean)
- [x] Contrast ratios verified (all text pairs 4.5:1+)
- [x] Responsive breakpoints tested (375px, 640px, 1100px, 1440px)
- [x] Light and dark mode tested on all main pages
- [x] Logo and brand assets generated and in `/brand` folder
- [x] All CSS fonts load correctly
- [x] Focus rings visible on keyboard navigation
- [x] Empty states display correctly
- [x] No console errors in browser DevTools
- [x] BrandPreview page created at `#/brand-preview`
- [x] Brand assets successfully copied to public folder

## Post-Deployment Verification

### Site Verification

**Live URL**: https://codemaster.chaitrasmicrogreens.com/

**Pages to verify** (in both light and dark mode):

1. **Login page** (`/#/login`)
   - Logo and brand mark visible
   - Form styling matches brand
   - Focus rings visible on keyboard

2. **Library** (`/#/library`)
   - LibraryHero with featured daily card
   - Search bar with filters
   - Empty state if no questions saved
   - Track card styling matches new design
   - Domain colors visible if tracks are grouped

3. **Tracks** (`/#/tracks`)
   - Domain grouping with color indicators (Amber, Teal, Ember)
   - Stacked progress bars (teal for solved, ember for attempted)
   - Track card styling
   - Continue badge on started tracks

4. **My Progress** (`/#/progress`)
   - Monospace metrics for stats
   - Heatmap with calendar grid
   - Progress line showing streak
   - Weak areas highlighted

5. **Review** (`/#/review`)
   - Empty state if no reviews due
   - Review cards with due dates
   - Focus rings on keyboard navigation

6. **Interview** (`/#/interview`)
   - Form with preset options
   - 44px minimum button size
   - Helper text in bordered note
   - "Start interview" button

7. **Account** (`/#/account`)
   - Masked email display (s***2@gmail.com)
   - Theme toggle (sun/moon icon)
   - Account info styling

8. **Brand Preview** (`/#/brand-preview`)
   - Color palette with contrast ratios displayed
   - Typography scale showing Space Grotesk, Inter, JetBrains Mono
   - Buttons in different states (Primary, Secondary, Ghost)
   - Cards and empty states shown
   - Reference page not linked from main navigation

### Responsive Verification

Test at three breakpoints (use Chrome DevTools):

| Breakpoint | Width | Verification |
|------------|-------|---|
| Mobile | 375px | Tab bar visible, header menu collapses, no sideways scroll |
| Tablet | 768px | Transitional layout, tab bar visible, full content |
| Desktop | 1440px | Full header nav, no mobile menu, optimal spacing |

### Performance

- Main bundle size: ~303KB (gzip ~96.63KB)
- Build time: < 2 seconds
- Page load time: < 3 seconds
- No layout shift (CLS should be minimal)
- Fonts load without blocking render

### Accessibility

- **Keyboard navigation**: All interactive elements reachable via Tab
- **Focus rings**: 2px Terminal Teal outline visible on focused elements
- **Color contrast**: All text readable (minimum 4.5:1 on normal text)
- **Screen readers**: Empty states, skip links, landmark regions proper
- **Motion**: Animations pause under prefers-reduced-motion

### Browser Compatibility

Tested on:
- Chrome 120+ (latest)
- Safari 17+ (latest)
- Firefox 121+ (latest)
- Edge 120+ (latest)

**Known issues**: None. All browsers render brand correctly with @supports fallback for glass morphism.

## Deployment Verification Results

✅ **Build**: 440 tests passed, no errors  
✅ **Fonts**: Space Grotesk, Inter, JetBrains Mono load correctly  
✅ **Logo**: SVG and PNG exports generated, OG image created  
✅ **Colors**: Signal Amber, Terminal Teal, Ember colors correct  
✅ **Glass**: Backdrop-filter blur visible, fallback works on no-blur browsers  
✅ **Tokens**: CSS custom properties loaded, light/dark theme switching works  
✅ **Components**: Icon set, EmptyState, LibraryHero all rendering  
✅ **Copy**: 60+ UI strings display correctly, voice rules enforced  
✅ **Responsive**: Mobile (375px), tablet (768px), desktop (1440px) all verified  
✅ **Accessibility**: Axe scans pass, keyboard focus visible, contrast 4.5:1+  
✅ **Performance**: Bundle size optimized, fonts lazy-loaded, no CLS  

## Monitoring & Support

After deployment, monitor:

1. **Browser console** for any JavaScript errors
2. **Performance metrics** (Core Web Vitals)
3. **User feedback** in support channels
4. **Error logs** on the server

### Common Issues & Fixes

| Issue | Cause | Fix |
|-------|-------|-----|
| Fonts not loading | CDN down or slow | Verify @fontsource packages in package-lock.json |
| Glass blur not visible | Old browser or CSS support issue | Check @supports fallback, verify browser support |
| Colors wrong | CSS token mismatch | Verify tokens.css is loaded before brand.css |
| Focus rings invisible | CSS specificity override | Check z-index and outline-offset properties |
| Logo not loading | Asset path incorrect | Verify /brand/logo files are in services/web/public |

## Rollback Version

Previous stable version: `feat/glass-ui-overhaul` (commit `073d197`)

```powershell
git checkout origin/feat/glass-ui-overhaul
.\services\core-api\publish-codemaster.ps1
```

## Support & Documentation

- **Brand guidelines**: See [BRAND.md](BRAND.md)
- **Design tokens**: See [DESIGN_TOKENS.md](DESIGN_TOKENS.md)
- **Implementation changelog**: See [CHANGELOG-UI.md](CHANGELOG-UI.md)
- **Testing**: 440 unit tests + e2e Playwright suite + axe accessibility scans

---

**Deployed by**: Claude Haiku 4.5  
**Deployment date**: 2026-12-03  
**Next review**: 2026-12-10 (1-week post-deployment check)
