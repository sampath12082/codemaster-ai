import { STATUS_LABEL, type Status } from '../progress';

// Nothing is shown for a question that has not been tried, so the badges stand out.
export function StatusBadge({ status }: { status: Status }) {
  if (status === 'todo') return null;
  return <span className={`status ${status}`}>{status === 'solved' ? '✓ ' : ''}{STATUS_LABEL[status]}</span>;
}
