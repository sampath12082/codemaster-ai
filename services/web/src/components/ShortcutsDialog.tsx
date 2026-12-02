import { useEffect, useState } from 'react';
import { isHelpKey, isTypingTarget, SHORTCUT_GROUPS } from '../shortcuts';
import { Modal } from './Modal';
import '../workspace.css';

const OPEN_EVENT = 'codemaster:open-shortcuts';

/** Opens the shortcut sheet from anywhere on the page (the Shortcuts button uses this). */
export function openShortcuts(): void {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/** The "Shortcuts" button. It shows its key in the tooltip and to assistive technology. */
export function ShortcutsButton() {
  return (
    <button
      type="button"
      className="secondary shortcuts-button"
      title="Keyboard shortcuts (?)"
      aria-keyshortcuts="?"
      onClick={openShortcuts}
    >
      Shortcuts
    </button>
  );
}

/**
 * Listens for "?" (when not typing) and the Shortcuts button, and shows the cheat sheet. Mount it once, in the
 * app shell. It does not open over another dialog.
 */
export function ShortcutsDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isHelpKey(e) || isTypingTarget(e.target as HTMLElement | null)) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      e.preventDefault();
      setOpen(true);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  if (!open) return null;
  return (
    <Modal title="Keyboard shortcuts" onClose={() => setOpen(false)}>
      <p className="muted modal-note">Shortcuts that need a code editor work while the cursor is in it.</p>
      <div className="shortcut-groups">
        {SHORTCUT_GROUPS.map((group) => (
          <section key={group.title} aria-labelledby={`sc-${group.title.replace(/\W+/g, '-')}`}>
            <h3 id={`sc-${group.title.replace(/\W+/g, '-')}`}>{group.title}</h3>
            <dl className="shortcut-list">
              {group.entries.map((entry) => (
                <div key={entry.keys} className="shortcut-row">
                  <dt><kbd>{entry.keys}</kbd></dt>
                  <dd>{entry.action}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <div className="modal-actions">
        <button type="button" onClick={() => setOpen(false)}>Close</button>
      </div>
    </Modal>
  );
}
