import { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api';
import { loadTheme, saveTheme, type Theme } from './theme';
import { clearSession } from './navigation';
import { AuthPage } from './pages/AuthPage';
import { Library } from './pages/Library';
import { Problem } from './pages/Problem';
import { Interview } from './pages/Interview';
import { MyProgress } from './pages/MyProgress';

// Hash routes (#/library, #/q/<id>, #/interview, #/progress) keep the app working on any static host with no server rewrites.
function currentRoute(hash: string): { name: string; id?: string } {
  const path = hash.replace(/^#/, '');
  if (path.startsWith('/q/')) return { name: 'problem', id: decodeURIComponent(path.slice(3)) };
  if (path === '/interview') return { name: 'interview' };
  if (path === '/progress') return { name: 'progress' };
  if (path === '/login' || path === '/register') return { name: 'auth' };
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

  const route = currentRoute(hash);

  useEffect(() => {
    if (!signedIn && route.name !== 'auth') window.location.hash = '#/login';
  }, [signedIn, route.name]);

  async function signOut() {
    try {
      await api.logout(null);
    } catch {
      // Sign-out is local even if the server call fails.
    }
    setToken(null);
    clearSession();
    setSignedIn(false);
    window.location.hash = '#/login';
  }

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#/library">CodeMaster AI</a>
        <div className="topbar-end">
          {signedIn && (
            <nav>
              <a href="#/library" className={route.name === 'library' ? 'active' : ''}>Questions</a>
              <a href="#/interview" className={route.name === 'interview' ? 'active' : ''}>Mock interview</a>
              <a href="#/progress" className={route.name === 'progress' ? 'active' : ''}>My progress</a>
              <button type="button" className="link" onClick={signOut}>Sign out</button>
            </nav>
          )}
          <button type="button" className="theme-switch" onClick={toggleTheme}>
            {theme === 'light' ? 'Dark mode' : 'Light mode'}
          </button>
        </div>
      </header>
      <main>
        {route.name === 'auth' && <AuthPage onSignedIn={() => { setSignedIn(true); window.location.hash = '#/library'; }} />}
        {route.name === 'library' && signedIn && <Library />}
        {route.name === 'problem' && signedIn && route.id && <Problem key={route.id} id={route.id} />}
        {route.name === 'interview' && signedIn && <Interview />}
        {route.name === 'progress' && signedIn && <MyProgress />}
      </main>
    </div>
  );
}
