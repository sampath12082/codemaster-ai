import { useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api';
import { EMPTY_FILTERS, distinct, filterQuestions, skillsOf, type Filters } from '../filter';
import { FilterPanel } from '../components/FilterPanel';
import { QuestionCard } from '../components/QuestionCard';
import type { Question } from '../types';

export function Library() {
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);

  useEffect(() => {
    api.questions()
      .then(setQuestions)
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) window.location.hash = '#/login';
        setError((err as Error).message);
      });
  }, []);

  const visible = useMemo(() => (questions ? filterQuestions(questions, filters) : []), [questions, filters]);

  if (error) return <p role="alert" className="error">Could not load questions: {error}</p>;
  if (!questions) return <p>Loading questions…</p>;

  return (
    <div className="library">
      <FilterPanel
        filters={filters}
        onChange={setFilters}
        technologies={distinct(questions.map((q) => q.technology))}
        skills={skillsOf(questions)}
        resultCount={visible.length}
        totalCount={questions.length}
      />
      <section className="grid" aria-label="Questions">
        {visible.length === 0 && <p className="empty">No questions match these filters.</p>}
        {visible.map((q) => (
          <QuestionCard key={q.id} question={q} />
        ))}
      </section>
    </div>
  );
}
