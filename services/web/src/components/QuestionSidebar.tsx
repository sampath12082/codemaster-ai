import '../workspace.css';

export type ItemState = 'done' | 'partial' | 'todo';

export interface SideItem {
  id: string;
  title: string;
  /** Visible status words, such as "Solved" or "Answered". Also read by screen readers. */
  label: string;
  state: ItemState;
  current: boolean;
  /** Flagged for review by the learner. Shown as a flag on the row. */
  flagged?: boolean;
  /** With a href the item is a link; with onSelect it is a button; with neither it is plain text. */
  href?: string;
  onSelect?: () => void;
}

/**
 * The question list beside a problem or an interview. It can collapse to a narrow strip, and it keeps its
 * open or closed state for this browser. Each row shows the status words, not only a colour. With
 * onToggleFlaggedOnly the list gets a "Show only flagged" chip; the caller passes only the rows to show.
 */
export function QuestionSidebar({ items, open, onToggle, heading, flaggedOnly, onToggleFlaggedOnly }: {
  items: SideItem[];
  open: boolean;
  onToggle: () => void;
  heading: string;
  flaggedOnly?: boolean;
  onToggleFlaggedOnly?: () => void;
}) {
  const doneCount = items.filter((i) => i.state === 'done').length;
  return (
    <aside className={`qside${open ? '' : ' collapsed'}`} aria-label={heading}>
      <div className="qside-head">
        {open && (
          <span className="qside-title">
            {heading}{' '}
            <span className="muted">
              {flaggedOnly ? `${items.length} flagged` : `${doneCount} of ${items.length} done`}
            </span>
          </span>
        )}
        <button
          type="button"
          className="link qside-toggle"
          aria-expanded={open}
          aria-controls="qside-list"
          onClick={onToggle}
        >
          <span aria-hidden="true">{open ? '«' : '»'}</span>
          <span className="visually-hidden">{open ? `Hide ${heading.toLowerCase()}` : `Show ${heading.toLowerCase()}`}</span>
        </button>
      </div>
      {open && onToggleFlaggedOnly && (
        <div className="qside-filters">
          <button
            type="button"
            className="chip-toggle"
            aria-pressed={flaggedOnly ? 'true' : 'false'}
            onClick={onToggleFlaggedOnly}
          >
            Show only flagged
          </button>
        </div>
      )}
      <ol id="qside-list" className="qside-list" hidden={!open}>
        {items.map((item) => (
          <li key={item.id} className="qside-item">
            <Row item={item} />
          </li>
        ))}
        {items.length === 0 && open && <li className="muted qside-empty">No flagged questions yet.</li>}
      </ol>
    </aside>
  );
}

function Row({ item }: { item: SideItem }) {
  const content = (
    <>
      <span className={`qside-dot ${item.state}`} aria-hidden="true" />
      <span className="qside-text">
        <span className="qside-name">
          {item.flagged && <span className="qside-flag" aria-hidden="true">⚑ </span>}
          {item.title}
        </span>
        <span className="qside-state">{item.label}</span>
      </span>
    </>
  );
  const srLabel = `${item.title}, ${item.label}${item.flagged ? ', flagged for review' : ''}`;
  if (item.href) {
    return (
      <a href={item.href} className={`qside-row${item.current ? ' current' : ''}`} aria-current={item.current ? 'page' : undefined} aria-label={srLabel}>
        {content}
      </a>
    );
  }
  if (item.onSelect) {
    return (
      <button
        type="button"
        className={`qside-row${item.current ? ' current' : ''}`}
        aria-current={item.current ? 'step' : undefined}
        aria-label={srLabel}
        onClick={item.onSelect}
      >
        {content}
      </button>
    );
  }
  return (
    <span className={`qside-row${item.current ? ' current' : ''}`}>
      {content}
    </span>
  );
}
