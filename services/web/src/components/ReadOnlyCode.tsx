import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type { Language } from '../indent';
import { readOnlyCodeExtensions } from './cmSetup';

interface Props {
  code: string;
  language: Language;
  label: string;
}

/** Code shown with the editor's syntax colours and theme, but nothing can be typed into it. */
export function ReadOnlyCode({ code, language, label }: Props) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!host.current) return;
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({ doc: code, extensions: readOnlyCodeExtensions(language, label) }),
    });
    return () => view.destroy();
  }, [code, language, label]);

  return <div className="reference-code" ref={host} />;
}
