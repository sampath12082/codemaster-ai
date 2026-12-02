import { lazy, Suspense, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { api, getRefreshToken, getToken, SESSION_ENDED, setSession, signedInEmail } from './api';
import { ShortcutsDialog } from './components/ShortcutsDialog';
import './workspace.css';
import { loadTheme, saveTheme, type Theme } from './theme';
import { clearSession, trackOfHash } from './navigation';
import { AuthPage } from './pages/AuthPage';
import { ResetPassword } from './pages/ResetPassword';
import { Library } from './pages/Library';
import { Tracks } from './pages/Tracks';
import { TrackPage } from './pages/TrackPage';
import { Problem } from './pages/Problem';
import { Interview } from './pages/Interview';
import { ResumeInterview } from './pages/ResumeInterview';
import { BrandPreview } from './pages/BrandPreview';
import { hasStashedLaunchToken, launchTokenFromHash, stashLaunchToken } from './resume';
import { dueReviews, loadReview, todayKey } from './review';
import { TabBar } from './components/TabBar';
import { ThemeIcon } from './components/ThemeIcon';
import { Icon } from './components/Icon';
import { Wordmark } from './components/Logo';
import { copy } from './copy';
import { showsTabBar } from './tabs';

// Pages most visits never open load as their own chunks.
const MyProgress = lazy(() => import('./pages/MyProgress').then((m) => ({ default: m.MyProgress })));
const Account = lazy(() => import('./pages/Account').then((m) => ({ default: m.Account })));
const Review = lazy(() => import('./pages/Review').then((m) => ({ default: m.Review })));

// Hash routes (#/library, #/tracks, #/tracks/<id>, #/q/<id>, #/interview, #/progress) keep the app working on any static host with no server rewrites.
function currentRoute(hash: string): { name: string; id?: string } {
  // A query after "?" (filters, a track) is read by the page that owns it, not by the router.
  const path = hash.replace(/^#/, '').split('?')[0];
  if (path === '/brand-preview') return { name: 'brand-preview' };
  if (path === '/tracks') return { name: 'tracks' };
  if (path.startsWith('/tracks/')) return { name: 'track', id: decodeURIComponent(path.slice(8)) };
  if (path.startsWith('/q/')) return { name: 'problem', id: decodeURIComponent(path.slice(3)) };
  if (path === '/interview') return { name: 'interview' };
  if (path === '/resume-interview') return { name: 'resume' };
  if (path === '/progress') return { name: 'progress' };
  if (path === '/review') return { name: 'review' };
  if (path === '/account') return { name: 'account' };
  if (path === '/login' || path === '/register') return { name: 'auth' };
  if (path.startsWith('/reset-password')) return { name: 'reset' };
  return { name: 'library' };
}

export function App() {
  const [hash, setHash] = useState(window.location.hash);
  const [signedIn, setSignedIn] = useState(getToken() !== null);
  const [theme, setTheme] = useState<Theme>(loadTheme);

  function toggleTheme() {
    const next: Theme = theme === 'light' ? 'dark' : 'light';
    saveTheme(next);
    setTheme(next);
  }

  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Unsent code stays in the tab when a sign-in ends, so the same learner finds it after signing in again.
  const [ended, setEnded] = useState<{ email: string | null; returnTo: string } | null>(null);
  const lastEmail = useRef(signedInEmail());
  if (signedIn) lastEmail.current = signedInEmail() ?? lastEmail.current;

  useEffect(() => {
    const onEnded = () => {
      setEnded({ email: lastEmail.current, returnTo: window.location.hash });
      setSignedIn(false);
    };
    window.addEventListener(SESSION_ENDED, onEnded);
    return () => window.removeEventListener(SESSION_ENDED, onEnded);
  }, []);

  function onSignedIn() {
    const sameLearner = ended !== null && ended.email === signedInEmail();
    if (ended && !sameLearner) clearSession();
    setEnded(null);
    setSignedIn(true);
    // A portal link opened while signed out is waiting for the learner on the resume page.
    if (hasStashedLaunchToken()) {
      window.location.hash = '#/resume-interview';
      return;
    }
    const back = sameLearner && !/^#\/(login|register)$/.test(ended.returnTo) ? ended.returnTo : '';
    window.location.hash = back || '#/library';
  }

  const route = currentRoute(hash);
  // The number of reviews due, from the schedule kept on this device. It is read again whenever the page changes.
  const dueCount = signedIn ? dueReviews(loadReview(signedInEmail()), todayKey()).length : 0;

  useEffect(() => {
    if (!signedIn && route.name !== 'auth' && route.name !== 'reset') {
      if (route.name === 'resume') {
        const token = launchTokenFromHash(hash);
        if (token) stashLaunchToken(token);
      }
      window.location.hash = '#/login';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, route.name]);

  const tabBar = showsTabBar(route.name, signedIn);

  async function signOut() {
    try {
      await api.logout(getRefreshToken());
    } catch {
      // Sign-out is local even if the server call fails.
    }
    setSession(null);
    setEnded(null);
    clearSession();
    setSignedIn(false);
    window.location.hash = '#/login';
  }

  // On a phone the links sit in a menu panel. Escape closes it and returns focus to the Menu button.
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const topEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!topEnd.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

  // Following a link closes the menu.
  useEffect(() => setMenuOpen(false), [hash]);

  function onHeaderKey(e: ReactKeyboardEvent<HTMLElement>) {
    if (e.key === 'Escape' && menuOpen) {
      setMenuOpen(false);
      menuButton.current?.focus();
    }
  }

  return (
    <div className={`shell${tabBar ? ' has-tabbar' : ''}`}>
      <header className="topbar" onKeyDown={onHeaderKey}>
        <a className="brand" href="#/library" aria-label={copy.brand.name}><Wordmark /></a>
        <div className="topbar-end" ref={topEnd}>
          {signedIn && (
            <>
              <button
                ref={menuButton}
                type="button"
                className="secondary nav-toggle"
                aria-expanded={menuOpen}
                aria-controls="site-nav"
                onClick={() => setMenuOpen((open) => !open)}
              >
                <Icon name={menuOpen ? 'close' : 'menu'} size={18} /> {copy.nav.menu}
              </button>
              <nav id="site-nav" aria-label={copy.nav.label} className={menuOpen ? 'open' : undefined}>
                <div className="segmented">
                  <a href="#/library" className={route.name === 'library' ? 'active' : ''} aria-current={route.name === 'library' ? 'page' : undefined}>{copy.nav.questions}</a>
                  <a href="#/tracks" className={route.name === 'tracks' || route.name === 'track' ? 'active' : ''} aria-current={route.name === 'tracks' || route.name === 'track' ? 'page' : undefined}>{copy.nav.tracks}</a>
                  <a href="#/review" className={route.name === 'review' ? 'active' : ''} aria-current={route.name === 'review' ? 'page' : undefined}>
                    {copy.nav.review}{dueCount > 0 ? <span className="nav-count mono"> ({dueCount})</span> : null}
                  </a>
                  <a href="#/interview" className={route.name === 'interview' ? 'active' : ''} aria-current={route.name === 'interview' ? 'page' : undefined}>{copy.nav.interview}</a>
                  <a href="#/resume-interview" className={route.name === 'resume' ? 'active' : ''} aria-current={route.name === 'resume' ? 'page' : undefined}>{copy.nav.resume}</a>
                  <a href="#/progress" className={route.name === 'progress' ? 'active' : ''} aria-current={route.name === 'progress' ? 'page' : undefined}>{copy.nav.progress}</a>
                  <a href="#/account" className={route.name === 'account' ? 'active' : ''} aria-current={route.name === 'account' ? 'page' : undefined}>{copy.nav.account}</a>
                </div>
                <button type="button" className="ghost signout" onClick={signOut}><Icon name="signout" size={18} /> {copy.nav.signOut}</button>
              </nav>
            </>
          )}
          <button
            type="button"
            className="theme-switch"
            aria-label={copy.nav.darkMode}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? copy.nav.darkOnHint : copy.nav.darkOffHint}
            onClick={toggleTheme}
          >
            <ThemeIcon dark={theme === 'dark'} />
          </button>
        </div>
      </header>
      <ShortcutsDialog />
      <main>
        {route.name === 'brand-preview' && <BrandPreview />}
        {route.name === 'auth' && (
          <AuthPage
            notice={ended ? 'Your sign-in has ended. Sign in again to continue.' : null}
            onSignedIn={onSignedIn}
          />
        )}
        {route.name === 'reset' && <ResetPassword hash={hash} />}
        {route.name === 'library' && signedIn && <Library />}
        {route.name === 'tracks' && signedIn && <Tracks />}
        {route.name === 'track' && signedIn && route.id && <TrackPage key={route.id} id={route.id} />}
        {route.name === 'problem' && signedIn && route.id && <Problem key={route.id} id={route.id} trackId={trackOfHash(hash)} />}
        {route.name === 'interview' && signedIn && <Interview />}
        {route.name === 'resume' && signedIn && <ResumeInterview hash={hash} />}
        <Suspense fallback={<p>{copy.nav.loading}</p>}>
          {route.name === 'progress' && signedIn && <MyProgress />}
          {route.name === 'review' && signedIn && <Review />}
          {route.name === 'account' && signedIn && <Account />}
        </Suspense>
      </main>
      {tabBar && <TabBar route={route.name} />}
    </div>
  );
}
