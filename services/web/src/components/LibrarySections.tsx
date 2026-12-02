import { preloadEditor } from './Editor';
import { techLabel } from './QuestionCard';
import { StatusBadge } from './StatusBadge';
import { statusOf, type ProgressMap } from '../progress';
import type { Sections } from '../libraryModel';
import { questionHref } from '../navigation';
import type { QuestionSummary } from '../types';

function Rail({ id, title, items, progress }: { id: string; title: string; items: QuestionSummary[]; progress: ProgressMap }) {
  if (items.length === 0) return null;
  return (
    <section className="rail" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      <ul>
        {items.map((q) => (
          <li key={q.id}>
            <a className="rail-card" href={questionHref(q.id)} onMouseEnter={preloadEditor} onFocus={preloadEditor}>
              <span className="rail-title">{q.title}</span>
              <span className="rail-meta">
                <span className="tech">{techLabel(q.technology)}</span>
                <span className={`pill ${q.difficulty.toLowerCase()}`}>{q.difficulty.toLowerCase()}</span>
                <StatusBadge status={statusOf(progress, q.id)} />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The short lists above the grid: where the learner left off, what to try next, and what is new. */
export function LibrarySections({ sections, progress }: { sections: Sections; progress: ProgressMap }) {
  const { continueWith, recommended, fresh } = sections;
  if (continueWith.length + recommended.length + fresh.length === 0) return null;
  return (
    <div className="rails">
      <Rail id="rail-continue" title="Continue where you left off" items={continueWith} progress={progress} />
      <Rail id="rail-next" title="Recommended next" items={recommended} progress={progress} />
      <Rail id="rail-new" title="New" items={fresh} progress={progress} />
    </div>
  );
}
