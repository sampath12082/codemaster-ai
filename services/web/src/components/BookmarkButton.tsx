/** The star on a question card. A button beside the card's link, not inside it, so the card stays one link. */
export function BookmarkButton({ title, pressed, onToggle }: { title: string; pressed: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="bookmark"
      aria-pressed={pressed}
      aria-label={`Save for later: ${title}`}
      title={pressed ? 'Saved. Click to remove' : 'Save for later'}
      onClick={onToggle}
    >
      <span aria-hidden="true">{pressed ? '★' : '☆'}</span>
    </button>
  );
}
