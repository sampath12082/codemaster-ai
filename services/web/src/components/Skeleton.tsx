/**
 * Placeholders shown while a page loads. The region is marked busy and carries one line of text for screen readers
 * (the visible shapes are hidden from them); the shimmer stops when the system asks for reduced motion.
 */
export function SkeletonRegion({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className} role="status" aria-busy="true">
      <span className="visually-hidden">{label}</span>
      <div aria-hidden="true" style={{ display: 'contents' }}>{children}</div>
    </div>
  );
}

export function CardSkeletons({ count = 6 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton-card">
          <span className="skeleton title" />
          <span className="skeleton line" />
          <span className="skeleton line" style={{ width: '70%' }} />
        </div>
      ))}
    </>
  );
}

export function RowSkeletons({ count = 6 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton-card row">
          <span className="skeleton ring" />
          <span className="grow">
            <span className="skeleton title" style={{ width: '75%' }} />
            <span className="skeleton line" style={{ width: '50%' }} />
          </span>
        </div>
      ))}
    </>
  );
}
