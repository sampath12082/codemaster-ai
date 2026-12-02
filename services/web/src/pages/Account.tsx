import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { api, ApiError, SESSION_ENDED, setSession, signedInEmail } from '../api';
import { Modal } from '../components/Modal';
import {
  deletionConfirmed,
  DELETE_WORD,
  exportFileName,
  forgetLearner,
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD,
  passwordProblem,
  whenLabel,
} from '../accountModel';
import { clearSession } from '../navigation';
import type { AccountProfile, SignIn } from '../types';
import '../account.css';

function message(err: unknown): string {
  if (err instanceof ApiError && err.code === 'PASSWORD_WRONG') return 'That password is not correct.';
  return (err as Error).message || 'Something went wrong. Try again.';
}

/** Short messages that confirm an action. They are announced to screen readers and fade after a few seconds. */
function useToasts() {
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const next = useRef(1);
  const show = useCallback((text: string) => {
    const id = next.current++;
    setToasts((all) => [...all, { id, text }]);
    window.setTimeout(() => setToasts((all) => all.filter((t) => t.id !== id)), 6000);
  }, []);
  const region = (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast">{t.text}</div>
      ))}
    </div>
  );
  return { show, region };
}

/** Your account: name, password, devices, sign-in activity, and your data (export or delete). */
export function Account() {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [signIns, setSignIns] = useState<SignIn[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const toasts = useToasts();

  const load = useCallback(async () => {
    try {
      const [p, s] = await Promise.all([api.account(), api.signIns()]);
      setProfile(p);
      setSignIns(s);
      setLoadError(null);
    } catch (err) {
      setLoadError(message(err));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (loadError) return <p role="alert" className="error">Could not load your account: {loadError}</p>;
  if (!profile) return <p>Loading your account…</p>;

  return (
    <div className="account">
      <h1>Account</h1>
      <ProfileCard profile={profile} onChanged={setProfile} toast={toasts.show} />
      <PasswordCard toast={toasts.show} onChanged={load} />
      <DevicesCard profile={profile} signIns={signIns} />
      <DataCard email={profile.email} toast={toasts.show} />
      {toasts.region}
    </div>
  );
}

function ProfileCard({ profile, onChanged, toast }: {
  profile: AccountProfile;
  onChanged: (p: AccountProfile) => void;
  toast: (text: string) => void;
}) {
  const [name, setName] = useState(profile.displayName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errorId = useId();

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const updated = await api.renameAccount(name);
      onChanged(updated);
      setName(updated.displayName);
      toast('Display name saved.');
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-card" aria-labelledby="account-profile">
      <h2 id="account-profile">Profile</h2>
      <dl className="account-facts">
        <dt>Email</dt>
        <dd>{profile.email}</dd>
        <dt>Member since</dt>
        <dd>{whenLabel(profile.createdAt)}</dd>
      </dl>
      <form onSubmit={save}>
        <label>
          Display name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            required
            autoComplete="name"
            aria-describedby={error ? errorId : undefined}
          />
        </label>
        {error && <p id={errorId} role="alert" className="error">{error}</p>}
        <div className="account-actions">
          <button type="submit" disabled={busy || name.trim() === '' || name.trim() === profile.displayName}>Save name</button>
        </div>
      </form>
    </section>
  );
}

function PasswordCard({ toast, onChanged }: { toast: (text: string) => void; onChanged: () => Promise<void> }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const errorId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const problem = passwordProblem(next, again, current);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      await api.changePassword(current, next);
      setCurrent('');
      setNext('');
      setAgain('');
      toast('Password changed. Your other devices have been signed out.');
      await onChanged();
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-card" aria-labelledby="account-password">
      <h2 id="account-password">Change password</h2>
      <p className="muted">Changing your password signs you out on every other device. This one stays signed in.</p>
      <form onSubmit={submit}>
        <label>
          Current password
          <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" />
        </label>
        <label>
          New password ({MIN_PASSWORD} to {MAX_PASSWORD_BYTES} characters)
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} minLength={MIN_PASSWORD} maxLength={MAX_PASSWORD_BYTES} required autoComplete="new-password" />
        </label>
        <label>
          Type the new password again
          <input type="password" value={again} onChange={(e) => setAgain(e.target.value)} minLength={MIN_PASSWORD} maxLength={MAX_PASSWORD_BYTES} required autoComplete="new-password" aria-describedby={error ? errorId : undefined} />
        </label>
        {error && <p id={errorId} role="alert" className="error">{error}</p>}
        <div className="account-actions">
          <button type="submit" disabled={busy}>Change password</button>
        </div>
      </form>
    </section>
  );
}

function DevicesCard({ profile, signIns }: { profile: AccountProfile; signIns: SignIn[] }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function signOutEverywhere() {
    setError(null);
    setBusy(true);
    try {
      await api.signOutEverywhere();
      // This browser's sign-in has ended on the server too, so the app returns to the sign-in page.
      setSession(null);
      window.dispatchEvent(new Event(SESSION_ENDED));
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  return (
    <section className="account-card" aria-labelledby="account-devices">
      <h2 id="account-devices">Devices and sign-in activity</h2>
      <p>
        {profile.activeSessions === 1 ? '1 device is' : `${profile.activeSessions} devices are`} signed in to this account.
        Signing out everywhere ends all of them, including this one. A device can stay open for a few hours after that
        until its short-lived access ends.
      </p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="account-actions">
        <button type="button" className="secondary" onClick={signOutEverywhere} disabled={busy}>Sign out everywhere</button>
      </div>
      <h3>Recent sign-ins</h3>
      {signIns.length === 0 ? (
        <p className="muted">No sign-ins recorded yet. Only the time and a short device name are kept, never your address.</p>
      ) : (
        <ul className="signins" aria-label="Recent sign-ins">
          {signIns.map((s, i) => (
            <li key={`${s.at}-${i}`}>
              <span>{s.device}</span>
              <time dateTime={s.at}>{whenLabel(s.at)}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DataCard({ email, toast }: { email: string; toast: (text: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function download() {
    setError(null);
    setBusy(true);
    try {
      const text = await api.exportData();
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = exportFileName(new Date());
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast('Your data was downloaded.');
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="account-card" aria-labelledby="account-data">
      <h2 id="account-data">Your data</h2>
      <p>
        Download a JSON file with your account details, progress events, written answers and sign-in activity.
        Bookmarks, notes and your review schedule are kept in this browser only and are not part of it.
      </p>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="account-actions">
        <button type="button" className="secondary" onClick={download} disabled={busy}>Download my data</button>
      </div>
      <div className="danger-zone">
        <h3>Delete account</h3>
        <p>Deletes your account, progress and written answers for good. This cannot be undone.</p>
        <div className="account-actions">
          <button type="button" className="danger" onClick={() => setDeleting(true)}>Delete my account…</button>
        </div>
      </div>
      {deleting && <DeleteDialog email={email} onClose={() => setDeleting(false)} />}
    </section>
  );
}

function DeleteDialog({ email, onClose }: { email: string; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const noteId = useId();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.deleteAccount(password);
      setSession(null);
      forgetLearner(signedInEmail() ?? email);
      clearSession();
      // A full reload leaves no copy of the learner's data in the running page.
      window.location.hash = '#/register';
      window.location.reload();
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="Delete your account?" role="alertdialog" describedBy={noteId} onClose={onClose}>
      <form onSubmit={submit}>
        <p id={noteId} className="modal-note">
          This deletes {email}, all your progress and written answers, and ends every sign-in. It cannot be undone.
        </p>
        <label>
          Type {DELETE_WORD} to confirm
          <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        </label>
        <label>
          Your password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </label>
        {error && <p role="alert" className="error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="danger" disabled={busy || !deletionConfirmed(typed) || password === ''}>
            Delete my account
          </button>
        </div>
      </form>
    </Modal>
  );
}
