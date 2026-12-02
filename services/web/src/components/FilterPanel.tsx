import { useState, type FormEvent, type RefObject } from 'react';
import { EMPTY_FILTERS, FORMAT_OPTIONS, type Filters } from '../filter';
import type { CountedFilter, SavedFilter } from '../libraryModel';
import { techLabel } from './QuestionCard';
import { SearchableSelect } from './SearchableSelect';

export type FilterCounts = Record<CountedFilter, Map<string, number>>;

interface Props {
  filters: Filters;
  onChange: (filters: Filters) => void;
  technologies: string[];
  skills: string[];
  resultCount: number;
  totalCount: number;
  /** How many questions each option would show. Without it the options carry no number. */
  counts?: FilterCounts;
  searchRef?: RefObject<HTMLInputElement>;
  /** False when the search box is shown elsewhere (the phone layout keeps it above the list). */
  showSearch?: boolean;
  saved?: SavedFilter[];
  onSave?: (name: string) => void;
  onApplySaved?: (saved: SavedFilter) => void;
  onRemoveSaved?: (saved: SavedFilter) => void;
}

// An option reads "Java (211)". One with no questions is disabled unless it is the current choice.
function Options({ values, label, counts, current }: {
  values: string[];
  label: (value: string) => string;
  counts?: Map<string, number>;
  current: string;
}) {
  return (
    <>
      {values.map((value) => {
        const n = counts?.get(value) ?? 0;
        return (
          <option key={value} value={value} disabled={counts !== undefined && n === 0 && value !== current}>
            {counts ? `${label(value)} (${n})` : label(value)}
          </option>
        );
      })}
    </>
  );
}

export function FilterPanel({
  filters, onChange, technologies, skills, resultCount, totalCount, counts, searchRef, showSearch = true,
  saved = [], onSave, onApplySaved, onRemoveSaved,
}: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const active = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const all = (key: keyof FilterCounts, text: string) => (counts ? `${text} (${counts[key].get('') ?? 0})` : text);

  function submitName(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !onSave) return;
    onSave(name);
    setName('');
    setNaming(false);
  }

  return (
    <aside className="filters" aria-label="Filter questions">
      {showSearch && (
        <input
          ref={searchRef}
          type="search"
          placeholder="Search by title or skill  ( / )"
          value={filters.search}
          onChange={(e) => set({ search: e.target.value })}
          aria-label="Search questions"
          aria-keyshortcuts="/"
        />
      )}
      <label>
        Technology
        <select value={filters.technology} onChange={(e) => set({ technology: e.target.value })}>
          <option value="">{all('technology', 'All')}</option>
          <Options values={technologies} label={techLabel} counts={counts?.technology} current={filters.technology} />
        </select>
      </label>
      <label>
        Level
        <select value={filters.difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
          <option value="">{all('difficulty', 'All')}</option>
          <Options
            values={['EASY', 'MEDIUM', 'HARD']}
            label={(v) => v.charAt(0) + v.slice(1).toLowerCase()}
            counts={counts?.difficulty}
            current={filters.difficulty}
          />
        </select>
      </label>
      <label>
        Format
        <select value={filters.format} onChange={(e) => set({ format: e.target.value })}>
          <option value="">{all('format', 'All formats')}</option>
          <Options
            values={FORMAT_OPTIONS.map((f) => f.value)}
            label={(v) => FORMAT_OPTIONS.find((f) => f.value === v)?.label ?? v}
            counts={counts?.format}
            current={filters.format}
          />
        </select>
      </label>
      <label>
        My status
        <select value={filters.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">{all('status', 'All')}</option>
          <Options
            values={['todo', 'attempted', 'solved']}
            label={(v) => (v === 'todo' ? 'Not tried' : v === 'attempted' ? 'Attempted' : 'Solved')}
            counts={counts?.status}
            current={filters.status}
          />
        </select>
      </label>
      <SearchableSelect
        label="Skill"
        value={filters.skill}
        allLabel={all('skill', 'All skills')}
        options={skills.map((value) => {
          const n = counts?.skill.get(value) ?? 0;
          return { value, label: value, count: counts ? n : undefined, disabled: counts !== undefined && n === 0 && value !== filters.skill };
        })}
        onChange={(skill) => set({ skill })}
      />
      <div className="filter-foot">
        <span>{resultCount} of {totalCount} questions</span>
        {active && <button type="button" className="link" onClick={() => onChange(EMPTY_FILTERS)}>Clear</button>}
      </div>
      {onSave && (
        <div className="saved-filters">
          {saved.length > 0 && (
            <ul aria-label="Saved filters">
              {saved.map((s) => (
                <li key={s.name}>
                  <button type="button" className="saved-chip" onClick={() => onApplySaved?.(s)}>{s.name}</button>
                  <button type="button" className="link saved-remove" aria-label={`Remove saved filter ${s.name}`} onClick={() => onRemoveSaved?.(s)}>
                    <span aria-hidden="true">×</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {active && !naming && (
            <button type="button" className="link" onClick={() => setNaming(true)}>Save this filter</button>
          )}
          {naming && (
            <form className="saved-form" onSubmit={submitName}>
              <input
                aria-label="Name for this filter"
                value={name}
                maxLength={40}
                autoFocus
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setNaming(false);
                  }
                }}
              />
              <button type="submit" disabled={!name.trim()}>Save</button>
            </form>
          )}
        </div>
      )}
    </aside>
  );
}
