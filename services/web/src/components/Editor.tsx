import type { KeyboardEvent } from 'react';
import { indentLines, insertIndent, newline, type EditResult } from '../editorIndent';

interface Props {
  value: string;
  onChange: (value: string) => void;
  label: string;
}

// Maps a key press to an edit, or null when the default browser behaviour should run.
function editFor(e: KeyboardEvent<HTMLTextAreaElement>): EditResult | null {
  const ta = e.currentTarget;
  const { selectionStart: s, selectionEnd: en, value } = ta;
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
  if (e.key === 'Enter' && plain && !e.shiftKey) return newline(value, s, en);
  if (e.key === 'Tab' && plain) {
    return s === en && !e.shiftKey ? insertIndent(value, s, en) : indentLines(value, s, en, e.shiftKey);
  }
  return null;
}

export function Editor({ value, onChange, label }: Props) {
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    const edit = editFor(e);
    if (!edit) return;
    e.preventDefault();
    const ta = e.currentTarget;
    onChange(edit.value);
    // React updates the value on the next render, so the caret is restored after it.
    requestAnimationFrame(() => ta.setSelectionRange(edit.start, edit.end));
  }

  return (
    <textarea
      className="editor"
      aria-label={label}
      spellCheck={false}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
    />
  );
}
