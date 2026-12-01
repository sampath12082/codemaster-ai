import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { clampSplit, loadLayout, loadSplit, saveLayout, saveSplit, splitAfterKey, type PaneLayout } from '../layoutPrefs';

interface Props {
  left: ReactNode;
  right: ReactNode;
  /** Names the divider for screen readers, for example "statement and editor". */
  label: string;
}

/**
 * Two panes side by side on wide screens, each scrolling on its own, with a divider the learner can drag or move
 * with the keyboard. Below 1000px the panes always stack and the page scrolls as one, so a phone never scrolls
 * sideways. The layout choice and the divider position are remembered for this browser.
 */
export function SplitPanes({ left, right, label }: Props) {
  const [layout, setLayout] = useState<PaneLayout>(() => loadLayout());
  const [percent, setPercent] = useState<number>(() => loadSplit());
  const [dragging, setDragging] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  function choose(next: PaneLayout) {
    setLayout(next);
    saveLayout(next);
  }

  function move(next: number | null) {
    if (next === null) return;
    setPercent(next);
    saveSplit(next);
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!dragging || !root.current) return;
    const rect = root.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    setPercent(clampSplit(((e.clientX - rect.left) / rect.width) * 100));
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    saveSplit(percent);
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const next = splitAfterKey(percent, e.key);
    if (next === null) return;
    e.preventDefault();
    move(next);
  }

  const style = { '--split': `${percent}%` } as CSSProperties;
  return (
    <div className="panes-wrap">
      <div className="panes-toolbar" role="group" aria-label="Pane layout">
        <button type="button" className="secondary" aria-pressed={layout === 'split'} onClick={() => choose('split')}>
          Side by side
        </button>
        <button type="button" className="secondary" aria-pressed={layout === 'stacked'} onClick={() => choose('stacked')}>
          Stacked
        </button>
      </div>
      <div ref={root} className={`panes ${layout}${dragging ? ' dragging' : ''}`} style={style}>
        <div className="pane pane-left">{left}</div>
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label={`Resize ${label}`}
          aria-valuemin={30}
          aria-valuemax={70}
          aria-valuenow={percent}
          aria-valuetext={`${percent}% for the left pane`}
          tabIndex={0}
          className="divider"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
        />
        <div className="pane pane-right">{right}</div>
      </div>
    </div>
  );
}
