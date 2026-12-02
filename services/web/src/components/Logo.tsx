/** The CodeMaster AI mark: angle brackets around a rising three-bar streak. Decorative; the wordmark carries the name. */
export function Mark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
      <path d="M21 15 5 32l16 17M43 15l16 17-16 17" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="25" y="37" width="4" height="9" rx="2" fill="var(--cm-amber-500)" />
      <rect x="30" y="29" width="4" height="17" rx="2" fill="var(--cm-amber-500)" />
      <rect x="35" y="21" width="4" height="25" rx="2" fill="var(--cm-amber-500)" />
    </svg>
  );
}

/** Mark and wordmark side by side (the horizontal lockup), as text so it uses the page font. */
export function Wordmark() {
  return (
    <>
      <Mark size={30} className="brand-mark" />
      <span className="brand-name">CodeMaster <span className="brand-ai">AI</span></span>
    </>
  );
}
