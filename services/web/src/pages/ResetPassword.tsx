import { useState, type FormEvent } from 'react';
import { api, ApiError, setSession } from '../api';

/** The token from a reset link such as `#/reset-password?token=abc`, or an empty string. */
export function resetTokenFromHash(hash: string): string {
  const query = hash.split('?')[1] ?? '';
  return new URLSearchParams(query).get('token') ?? '';
}

export function ResetPassword({ hash }: { hash: string }) {
  // The link is taken out of the address bar as soon as the page has read it.
  const [token] = useState(() => {
    const found = resetTokenFromHash(hash);
    if (found) window.history.replaceState(null, '', '#/reset-password');
    return found;
  });
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== again) {
      setError('The two passwords are not the same.');
      return;
    }
    setBusy(true);
    try {
      await api.resetPassword(token, password);
      // Every sign-in of this account has ended on the server, including this browser's.
      setSession(null);
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'RESET_TOKEN_INVALID') {
        setError('This reset link has expired or was already used. Ask for a new one.');
      } else {
        setError((err as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }

  if (!token && !done) {
    return (
      <section className="auth">
        <h1>Choose a new password</h1>
        <p role="alert" className="error">This page needs the link from your reset email. Ask for a new link.</p>
        <a href="#/login">Back to sign in</a>
      </section>
    );
  }

  if (done) {
    return (
      <section className="auth">
        <h1>Password changed</h1>
        <p role="status">Your password has been changed. Sign in with the new one.</p>
        <button type="button" onClick={() => { window.location.hash = '#/login'; window.location.reload(); }}>
          Sign in
        </button>
      </section>
    );
  }

  return (
    <section className="auth">
      <h1>Choose a new password</h1>
      <form onSubmit={submit}>
        <label>
          New password (12 to 72 characters)
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={12} maxLength={72} required autoComplete="new-password" />
        </label>
        <label>
          Type it again
          <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} minLength={12} maxLength={72} required autoComplete="new-password" />
        </label>
        {error && (
          <p role="alert" className="error">
            {error}
            {error.startsWith('This reset link') && <> <a href="#/login">Back to sign in</a></>}
          </p>
        )}
        <button type="submit" disabled={busy}>Change password</button>
      </form>
    </section>
  );
}
