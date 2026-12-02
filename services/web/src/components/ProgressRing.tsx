/** A small ring showing solved out of total. The label is for screen readers; the numbers are also drawn. */
export function ProgressRing({ solved, attempted = 0, total, size = 56, label: given }: { solved: number; attempted?: number; total: number; size?: number; label?: string }) {
  const stroke = size >= 72 ? 8 : 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const solvedLength = total > 0 ? (solved / total) * circumference : 0;
  const attemptedLength = total > 0 ? (attempted / total) * circumference : 0;
  const label = given ?? `${solved} of ${total} solved${attempted ? `, ${attempted} attempted` : ''}`;
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <g transform={`rotate(-90 ${size / 2} ${size / 2})`} fill="none" strokeWidth={stroke}>
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={radius} />
        {attemptedLength > 0 && (
          <circle
            className="ring-attempted"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeDasharray={`${attemptedLength} ${circumference}`}
            strokeDashoffset={-solvedLength}
          />
        )}
        {solvedLength > 0 && (
          <circle
            className="ring-solved"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeDasharray={`${solvedLength} ${circumference}`}
          />
        )}
      </g>
      <text className="ring-text" x="50%" y="50%" textAnchor="middle" dominantBaseline="central" aria-hidden="true">
        {solved}/{total}
      </text>
    </svg>
  );
}
