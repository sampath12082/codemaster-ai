export type ItemState = 'done' | 'partial' | 'todo';

export interface SideItem {
  id: string;
  title: string;
  /** Visible status words, such as "Solved" or "Answered". Also read by screen readers. */
  label: string;
  state: ItemState;
  current: boolean;
  /** With a href the item is a link; with onSelect it is a button; with neither it is plain text. */
  href?: string;
  onSelect?: () => void;
}

/**
 * The question list beside a problem or an interview. It can collapse to a narrow strip, and it keeps its
 * open or closed state for this browser. Each row shows the status words, not only a colour.
 */
export function QuestionSidebar({ items, open, onToggle, heading }: {
  items: SideItem[];
  open: boolean;
  onToggle: () => void;
  heading: string;
}) {
  const doneCount = items.filter((i) => i.state === 'done').length;
  return (
    <aside className={`qside${open ? '' : ' collapsed'}`} aria-label={heading}>
      <div className="qside-head">
        {open && (
          <span className="qside-title">
            {heading} <span className="muted">{doneCount} of {items.length} done</span>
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
      <ol id="qside-list" className="qside-list" hidden={!open}>
        {items.map((item) => (
          <li key={item.id} className="qside-item">
            <Row item={item} />
          </li>
        ))}
      </ol>
    </aside>
  );
}

function Row({ item }: { item: SideItem }) {
  const content = (
    <>
      <span className={`qside-dot ${item.state}`} aria-hidden="true" />
      <span className="qside-text">
        <span className="qside-name">{item.title}</span>
        <span className="qside-state">{item.label}</span>
      </span>
    </>
  );
  const srLabel = `${item.title}, ${item.label}`;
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
