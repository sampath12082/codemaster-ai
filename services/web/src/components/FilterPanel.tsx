import { EMPTY_FILTERS, FORMAT_OPTIONS, type Filters } from '../filter';
import { techLabel } from './QuestionCard';

interface Props {
  filters: Filters;
  onChange: (filters: Filters) => void;
  technologies: string[];
  skills: string[];
  resultCount: number;
  totalCount: number;
}

export function FilterPanel({ filters, onChange, technologies, skills, resultCount, totalCount }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const active = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);

  return (
    <aside className="filters" aria-label="Filter questions">
      <input
        type="search"
        placeholder="Search by title or skill"
        value={filters.search}
        onChange={(e) => set({ search: e.target.value })}
        aria-label="Search questions"
      />
      <label>
        Technology
        <select value={filters.technology} onChange={(e) => set({ technology: e.target.value })}>
          <option value="">All</option>
          {technologies.map((t) => (
            <option key={t} value={t}>{techLabel(t)}</option>
          ))}
        </select>
      </label>
      <label>
        Level
        <select value={filters.difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
          <option value="">All</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </select>
      </label>
      <label>
        Format
        <select value={filters.format} onChange={(e) => set({ format: e.target.value })}>
          <option value="">All formats</option>
          {FORMAT_OPTIONS.map((f) => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>
      </label>
      <label>
        My status
        <select value={filters.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">All</option>
          <option value="todo">Not tried</option>
          <option value="attempted">Attempted</option>
          <option value="solved">Solved</option>
        </select>
      </label>
      <label>
        Skill
        <select value={filters.skill} onChange={(e) => set({ skill: e.target.value })}>
          <option value="">All skills</option>
          {skills.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </label>
      <div className="filter-foot">
        <span>{resultCount} of {totalCount} questions</span>
        {active && <button type="button" className="link" onClick={() => onChange(EMPTY_FILTERS)}>Clear</button>}
      </div>
    </aside>
  );
}
