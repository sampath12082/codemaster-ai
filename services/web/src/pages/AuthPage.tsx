import { useState, type FormEvent } from 'react';
import { api, ApiError, setSession } from '../api';

export function AuthPage({ onSignedIn, notice }: { onSignedIn: () => void; notice: string | null }) {
  const [mode, setMode] = useState<'login' | 'register'>(
    window.location.hash === '#/register' ? 'register' : 'login',
  );
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'register') {
        await api.register(email, displayName, password);
      }
      setSession(await api.login(email, password));
      onSignedIn();
    } catch (err) {
      setError(err instanceof ApiError && err.status === 401 ? 'Email or password is wrong.' : (err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth">
      <h1>{mode === 'login' ? 'Sign in' : 'Create your account'}</h1>
      {notice && <p role="status">{notice}</p>}
      <form onSubmit={submit}>
        {mode === 'register' && (
          <label>
            Display name
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
          </label>
        )}
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </label>
        <label>
          Password (12 to 72 characters)
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={12} maxLength={72} required />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" disabled={busy}>{mode === 'login' ? 'Sign in' : 'Create account'}</button>
      </form>
      <button type="button" className="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}
      </button>
    </section>
  );
}
