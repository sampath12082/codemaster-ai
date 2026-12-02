import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusables(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.closest('[hidden]'));
}

interface Props {
  title: string;
  /** "alertdialog" for a question that needs an answer, such as a confirmation. */
  role?: 'dialog' | 'alertdialog';
  describedBy?: string;
  onClose: () => void;
  /** "sheet" slides up from the bottom edge (used for the phone filters). */
  variant?: 'sheet';
  children: ReactNode;
}

/**
 * A modal dialog. Focus moves into it when it opens, Tab and Shift+Tab stay inside it, Escape closes it, and
 * focus returns to whatever had it before. The first control inside the dialog gets the focus, so put the
 * safe choice first in a confirmation.
 */
export function Modal({ title, role = 'dialog', describedBy, onClose, variant, children }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const first = focusables(panel.current)[0] ?? panel.current;
    first?.focus();
    return () => {
      if (before && typeof before.focus === 'function' && document.contains(before)) before.focus();
    };
  }, []);

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = focusables(panel.current);
    if (items.length === 0) {
      e.preventDefault();
      panel.current?.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    const inside = panel.current?.contains(active) ?? false;
    if (e.shiftKey && (active === first || !inside)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !inside)) {
      e.preventDefault();
      first.focus();
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={panel}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
        className={variant === 'sheet' ? 'modal sheet' : 'modal'}
        tabIndex={-1}
        onKeyDown={onKeyDown}
      >
        <h2 id={titleId} className="modal-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}
