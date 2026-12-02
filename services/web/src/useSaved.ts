import { useCallback, useRef, useState } from 'react';
import { signedInEmail } from './api';
import { loadSaved, setNote, storeSaved, toggleBookmark, type Saved } from './saved';

/** The learner's bookmarks and notes. Every change is written to this device at once. */
export function useSaved(): { saved: Saved; toggle: (id: string) => void; saveNote: (id: string, text: string) => void } {
  const learner = signedInEmail();
  const latest = useRef<Saved | null>(null);
  if (latest.current === null) latest.current = loadSaved(learner);
  const [saved, setSaved] = useState<Saved>(latest.current);

  const update = useCallback(
    (change: (current: Saved) => Saved) => {
      const next = change(latest.current ?? loadSaved(learner));
      latest.current = next;
      storeSaved(learner, next);
      setSaved(next);
    },
    [learner],
  );
  const toggle = useCallback((id: string) => update((s) => toggleBookmark(s, id)), [update]);
  const saveNote = useCallback((id: string, text: string) => update((s) => setNote(s, id, text, new Date().toISOString())), [update]);
  return { saved, toggle, saveNote };
}
