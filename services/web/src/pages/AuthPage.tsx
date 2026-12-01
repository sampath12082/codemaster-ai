import { useState, type FormEvent } from 'react';
import { api, ApiError, setSession } from '../api';

type Mode = 'login' | 'register' | 'forgot';

export function AuthPage({ onSignedIn, notice }: { onSignedIn: () => void; notice: string | null }) {
  const [mode, setMode] = useState<Mode>(window.location.hash === '#/register' ? 'register' : 'login');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  function switchTo(next: Mode) {
    setMode(next);
    setError(null);
    setSent(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'forgot') {
        await api.forgotPassword(email);
        setSent(true);
        return;
      }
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

  if (mode === 'forgot') {
    return (
      <section className="auth">
        <h1>Reset your password</h1>
        {sent ? (
          <>
            <p role="status">
              If that address has an account, a reset link is on its way. It works once and for one hour. Check your
              spam folder if it does not arrive.
            </p>
            <button type="button" className="link" onClick={() => switchTo('login')}>Back to sign in</button>
          </>
        ) : (
          <>
            <p className="muted">Enter the email address of your account and we will send you a link to choose a new password.</p>
            <form onSubmit={submit}>
              <label>
                Email
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </label>
              {error && <p role="alert" className="error">{error}</p>}
              <button type="submit" disabled={busy}>Send reset link</button>
            </form>
            <button type="button" className="link" onClick={() => switchTo('login')}>Back to sign in</button>
          </>
        )}
      </section>
    );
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
      {mode === 'login' && (
        <button type="button" className="link" onClick={() => switchTo('forgot')}>Forgot password?</button>
      )}
      <button type="button" className="link" onClick={() => switchTo(mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Sign in'}
      </button>
    </section>
  );
}
