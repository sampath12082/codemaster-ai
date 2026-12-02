import type { ReactNode } from 'react';

export type EmptyArt = 'review' | 'history' | 'search' | 'saved';

/** Simple geometric art built from the mark's shapes (brackets and rising bars). Decorative. */
function Art({ kind }: { kind: EmptyArt }) {
  const brackets = (
    <path d="M30 22 14 40l16 18M66 22l16 18-16 18" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
  );
  return (
    <svg className="empty-art" viewBox="0 0 96 80" width="96" height="80" aria-hidden="true" focusable="false">
      {brackets}
      {kind === 'history' && (
        <>
          <rect x="38" y="46" width="5" height="10" rx="2.5" className="art-dim" />
          <rect x="45.5" y="38" width="5" height="18" rx="2.5" className="art-dim" />
          <rect x="53" y="30" width="5" height="26" rx="2.5" className="art-dim" />
        </>
      )}
      {kind === 'review' && <path d="M38 41l7 7 13-14" fill="none" stroke="var(--cm-teal-400)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
      {kind === 'search' && (
        <>
          <circle cx="46" cy="38" r="8" fill="none" stroke="var(--cm-amber-500)" strokeWidth="4" />
          <path d="M52 44l6 6" stroke="var(--cm-amber-500)" strokeWidth="4" strokeLinecap="round" />
        </>
      )}
      {kind === 'saved' && <path d="M40 28h16v26l-8-6-8 6z" fill="none" stroke="var(--cm-amber-500)" strokeWidth="4" strokeLinejoin="round" />}
    </svg>
  );
}

/** What a list says when it has nothing to show: a short title, why, and the next step as a link or button. */
export function EmptyState({ title, children, action, art = 'search' }: { title: string; children: ReactNode; action?: { label: string; href?: string; onClick?: () => void }; art?: EmptyArt }) {
  return (
    <div className="empty-state">
      <Art kind={art} />
      <h3>{title}</h3>
      <p>{children}</p>
      {action?.href && <a className="button" href={action.href}>{action.label}</a>}
      {action && !action.href && <button type="button" onClick={action.onClick}>{action.label}</button>}
    </div>
  );
}
