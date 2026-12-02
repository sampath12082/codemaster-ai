import { EmptyState } from './EmptyState';
import { copy } from '../copy';
import { CHART, chartPoints, trendDescription, trendSummary, type HistoryEntry } from '../interviewPlus';
import { formatSeconds } from '../timing';

function when(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/**
 * The learner's past interviews on this device: a score trend (an SVG with a text description) and the same
 * numbers as a table, which is always available under "Show scores as a table".
 */
export function InterviewHistory({ history, headingLevel = 2 }: { history: HistoryEntry[]; headingLevel?: 2 | 3 }) {
  const Heading = `h${headingLevel}` as 'h2' | 'h3';
  const summary = trendSummary(history);
  if (!summary) {
    return (
      <section className="interview-history" aria-labelledby="history-heading">
        <Heading id="history-heading">{copy.interview.historyTitle}</Heading>
        <EmptyState art="history" title={copy.interview.historyEmptyTitle}>
          {copy.interview.historyEmpty}
        </EmptyState>
      </section>
    );
  }
  const points = chartPoints(history);
  const { width, height, left, right, top, bottom } = CHART;
  const plotH = height - top - bottom;
  const gridlines = [0, 50, 100];
  return (
    <section className="interview-history" aria-labelledby="history-heading">
      <Heading id="history-heading">Interview history</Heading>
      <p className="muted">
        {summary.count} {summary.count === 1 ? 'interview' : 'interviews'}. Latest {summary.latest}%, best {summary.best}%, average {summary.average}%.
        Kept on this device only.
      </p>
      <svg
        className="trend-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-labelledby="trend-title"
        aria-describedby="trend-desc"
      >
        <title id="trend-title">Interview score trend</title>
        <desc id="trend-desc">{trendDescription(history)}</desc>
        {gridlines.map((g) => {
          const y = top + plotH - (g / 100) * plotH;
          return (
            <g key={g}>
              <line x1={left} x2={width - right} y1={y} y2={y} className="trend-grid" />
              <text x={left - 6} y={y + 4} textAnchor="end" className="trend-label">{g}%</text>
            </g>
          );
        })}
        {points.length > 1 && (
          <polyline className="trend-line" fill="none" points={points.map((p) => `${p.x},${p.y}`).join(' ')} />
        )}
        {points.map((p) => (
          <circle key={p.entry.at} className="trend-dot" cx={p.x} cy={p.y} r={4} />
        ))}
        <text x={left} y={height - 8} className="trend-label">Oldest</text>
        <text x={width - right} y={height - 8} textAnchor="end" className="trend-label">Latest</text>
      </svg>
      <details className="trend-table">
        <summary>Show scores as a table</summary>
        <div className="table-scroll">
          <table>
            <caption className="visually-hidden">Interview scores, latest first</caption>
            <thead>
              <tr><th scope="col">Date</th><th scope="col">Interview</th><th scope="col">Score</th><th scope="col">Solved</th><th scope="col">Time used</th></tr>
            </thead>
            <tbody>
              {[...history].reverse().map((e) => (
                <tr key={e.at}>
                  <td>{when(e.at)}</td>
                  <td>{e.label}</td>
                  <td>{e.score}%</td>
                  <td>{e.solved} of {e.total}</td>
                  <td>{formatSeconds(e.usedSeconds)} of {formatSeconds(e.budgetSeconds)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
