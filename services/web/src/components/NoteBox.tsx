import { useEffect, useId, useRef, useState } from 'react';
import { MAX_NOTE_LENGTH } from '../saved';

const SAVE_DELAY_MS = 500;

/**
 * A private note for one question. It saves by itself a moment after typing stops, when the box loses focus and when
 * the page is left. The note stays on this device (the parent writes it to this browser's storage).
 */
export function NoteBox({ initial, onSave }: { initial: string; onSave: (text: string) => void }) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState<'idle' | 'saved'>(initial ? 'saved' : 'idle');
  const id = useId();
  const pending = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const save = useRef(onSave);
  save.current = onSave;

  function flush() {
    window.clearTimeout(timer.current);
    if (pending.current === null) return;
    const value = pending.current;
    pending.current = null;
    save.current(value);
    setStatus('saved');
  }

  function change(value: string) {
    setText(value);
    setStatus('idle');
    pending.current = value;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, SAVE_DELAY_MS);
  }

  // Leaving the question with unsaved typing still keeps it.
  useEffect(() => {
    const onHide = () => flush();
    window.addEventListener('pagehide', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      window.clearTimeout(timer.current);
      if (pending.current !== null) save.current(pending.current);
    };
  }, []);

  return (
    <section className="notes" aria-labelledby={`${id}-label`}>
      <label id={`${id}-label`} htmlFor={id}>
        My private note
        <span className="muted notes-hint"> (kept on this device only)</span>
      </label>
      <textarea
        id={id}
        value={text}
        maxLength={MAX_NOTE_LENGTH}
        rows={4}
        placeholder="Anything worth remembering about this question"
        onChange={(e) => change(e.target.value)}
        onBlur={flush}
      />
      <span className="muted notes-status" role="status">{status === 'saved' && text.trim() !== '' ? 'Saved' : ''}</span>
    </section>
  );
}
