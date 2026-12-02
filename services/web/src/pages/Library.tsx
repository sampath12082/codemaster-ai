import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { api } from '../api';
import { distinct, filterQuestions, skillsOf, type Filters } from '../filter';
import { loadFilters, saveFilters, saveLibraryView, takeLibraryView } from '../navigation';
import { statusOf, type ProgressMap } from '../progress';
import { preloadEditor } from '../components/Editor';
import { FilterPanel } from '../components/FilterPanel';
import { QuestionCard } from '../components/QuestionCard';
import { whenIdle } from '../prefetch';
import { useSummaries } from '../useSummaries';
import '../library.css';

/** Cards drawn at first, and added each time the learner reaches the end of the list (or presses the button). */
export const PAGE_SIZE = 48;

export function Library() {
  const { questions, error, stale } = useSummaries();
  const [progress, setProgress] = useState<ProgressMap>({});
  const [filters, setFilters] = useState<Filters>(loadFilters);
  // Coming back from a question restores the cards shown and the scroll position. A fresh visit starts at the top.
  const [restore] = useState(() => takeLibraryView());
  const [shown, setShown] = useState(() => Math.max(PAGE_SIZE, restore?.shown ?? 0));
  const restored = useRef(false);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => saveFilters(filters), [filters]);

  // Completion marks are an extra: the library still works if they cannot be loaded.
  useEffect(() => {
    api.progress().then((d) => setProgress(d.questions ?? {})).catch(() => {});
  }, []);

  // The editor is the largest chunk a learner will need next. Fetch it when the list has settled.
  useEffect(() => {
    if (!questions) return;
    return whenIdle(preloadEditor);
  }, [questions]);

  const visible = useMemo(
    () => (questions ? filterQuestions(questions, filters, progress) : []),
    [questions, filters, progress],
  );
  const drawn = visible.slice(0, shown);
  const more = visible.length - drawn.length;

  // A changed filter or search starts again from the first page.
  function changeFilters(next: Filters) {
    setFilters(next);
    setShown(PAGE_SIZE);
  }

  // Load the next page when the end of the list comes into view. The button does the same for keyboard users
  // and for browsers without IntersectionObserver.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || more <= 0 || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setShown((n) => n + PAGE_SIZE);
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [more > 0, shown]);

  useEffect(() => {
    if (!questions || !restore || restored.current) return;
    restored.current = true;
    window.scrollTo(0, restore.scrollY);
  }, [questions, restore]);

  // Opening a card (mouse, touch or keyboard) records where the list was.
  function rememberView(e: MouseEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest('a.card')) {
      saveLibraryView({ shown, scrollY: window.scrollY });
    }
  }

  if (!questions && error) return <p role="alert" className="error">Could not load questions: {error}</p>;
  if (!questions) return <p>Loading questions…</p>;

  return (
    <div className="library">
      <FilterPanel
        filters={filters}
        onChange={changeFilters}
        technologies={distinct(questions.map((q) => q.technology))}
        skills={skillsOf(questions)}
        resultCount={visible.length}
        totalCount={questions.length}
      />
      {stale && (
        <p role="status" className="library-note">Showing the saved list. Could not refresh it: {error}</p>
      )}
      <section className="grid" aria-label="Questions" onClick={rememberView}>
        {visible.length === 0 && <p className="empty">No questions match these filters.</p>}
        {drawn.map((q) => (
          <QuestionCard key={q.id} question={q} status={statusOf(progress, q.id)} />
        ))}
      </section>
      {more > 0 && (
        <div className="library-more">
          <div ref={sentinel} className="library-sentinel" aria-hidden="true" />
          <button type="button" className="show-more" onClick={() => setShown((n) => n + PAGE_SIZE)}>
            Show more ({drawn.length} of {visible.length} shown)
          </button>
        </div>
      )}
    </div>
  );
}
