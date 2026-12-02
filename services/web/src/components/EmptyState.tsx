import type { ReactNode } from 'react';

/** What a list says when it has nothing to show: a short title, why, and the next step as a link or button. */
export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: { label: string; href?: string; onClick?: () => void } }) {
  return (
    <div className="empty-state">
      <svg className="empty-icon" viewBox="0 0 48 48" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="8" y="10" width="32" height="28" rx="6" />
        <path d="M16 20h16M16 27h10" />
      </svg>
      <h3>{title}</h3>
      <p>{children}</p>
      {action?.href && <a className="button" href={action.href}>{action.label}</a>}
      {action && !action.href && <button type="button" onClick={action.onClick}>{action.label}</button>}
    </div>
  );
}
