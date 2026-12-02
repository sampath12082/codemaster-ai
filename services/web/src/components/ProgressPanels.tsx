import { useRef, useState, type KeyboardEvent } from 'react';
import { techLabel } from './QuestionCard';
import { ProgressRing } from './ProgressRing';
import type { CalendarDay } from '../activity';
import { summarize } from '../activity';
import { GOAL_OPTIONS, goalStatus } from '../goal';
import { percentSolved, type AreaMastery, type TrackMastery } from '../mastery';
import { trackHref } from '../tracks';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2 Dec 2026" from "2026-12-02". Written out so the label does not depend on the browser's language. */
function longDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** The weekly goal: a choice of how many questions a week, and a ring showing this week's solved questions. */
export function WeeklyGoal({ goal, solved, onChange }: { goal: number; solved: number; onChange: (goal: number) => void }) {
  const status = goalStatus(goal, solved);
  return (
    <section className="panel goal-panel" aria-labelledby="goal-title">
      <h2 id="goal-title">Weekly goal</h2>
      <div className="goal-body">
        {goal > 0 && (
          <ProgressRing solved={Math.min(solved, goal)} total={goal} size={84} label={`${solved} of ${goal} solved this week`} />
        )}
        <div className="goal-text">
          <label className="goal-select">
            Questions to solve each week
            <select value={goal} onChange={(e) => onChange(Number(e.target.value))}>
              {GOAL_OPTIONS.map((n) => (
                <option key={n} value={n}>{n === 0 ? 'No goal' : `${n} a week`}</option>
              ))}
            </select>
          </label>
          <p role="status" className="goal-status">
            {goal === 0
              ? `Solved this week: ${solved}. Pick a goal to track your week (Monday to Sunday).`
              : status.reached
                ? `Goal reached: ${solved} solved this week.`
                : `${solved} of ${goal} solved this week. ${status.remaining} to go.`}
          </p>
        </div>
      </div>
    </section>
  );
}

/** Submissions per day for the last 12 weeks, one square per day, a column per week, Monday at the top. */
export function ActivityCalendar({ days }: { days: CalendarDay[] }) {
  const { activeDays, submissions } = summarize(days);
  const listRef = useRef<HTMLOListElement>(null);
  const firstReal = days.findIndex((d) => !d.future);
  const lastReal = days.reduce((last, d, i) => (d.future ? last : i), firstReal);
  const [active, setActive] = useState(lastReal);
  const label = (d: CalendarDay) =>
    `${longDay(d.day)}: ${d.count === 0 ? 'no submissions' : d.count === 1 ? '1 submission' : `${d.count} submissions`}`;
  /** One tab stop for the grid. Arrow keys move by day (left/right ones by week), like a calendar. */
  const onKeyDown = (e: KeyboardEvent<HTMLOListElement>) => {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = active + step;
    if (next < firstReal || next > lastReal || days[next]?.future) return;
    setActive(next);
    listRef.current?.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus();
  };
  return (
    <section className="panel" aria-labelledby="calendar-title">
      <h2 id="calendar-title">Activity</h2>
      <p className="muted">
        {submissions === 0
          ? 'No submissions in the last 12 weeks.'
          : `${activeDays} active ${activeDays === 1 ? 'day' : 'days'} and ${submissions} ${submissions === 1 ? 'submission' : 'submissions'} in the last 12 weeks.`}
      </p>
      <ol ref={listRef} className="cal" aria-label="Submissions per day, last 12 weeks" onKeyDown={onKeyDown}>
        {days.map((d, i) =>
          d.future ? (
            <li key={d.day} className="cal-day future" aria-hidden="true" />
          ) : (
            <li
              key={d.day}
              className="cal-day"
              data-level={d.level}
              data-count={d.count}
              data-index={i}
              data-tip={label(d)}
              tabIndex={i === active ? 0 : -1}
              aria-label={label(d)}
              onFocus={() => setActive(i)}
            />
          ),
        )}
      </ol>
      <div className="cal-legend muted" aria-hidden="true">
        Less
        {[0, 1, 2, 3, 4].map((level) => <span key={level} className="cal-day" data-level={level} />)}
        More
      </div>
      <p className="cal-key muted">Each square is a day, oldest week on the left and Monday at the top. A darker square means more submissions that day. Use the arrow keys to move between days.</p>
    </section>
  );
}

/** Mastery by concept: solved over total for each area of each technology. */
export function MasteryPanel({ areas }: { areas: AreaMastery[] }) {
  const byTechnology = new Map<string, AreaMastery[]>();
  for (const area of areas) byTechnology.set(area.technology, [...(byTechnology.get(area.technology) ?? []), area]);
  return (
    <section className="panel" aria-labelledby="mastery-title">
      <h2 id="mastery-title">Mastery by concept</h2>
      {areas.length === 0 && <p className="muted">Concept tracks are not available right now.</p>}
      {[...byTechnology.entries()].map(([technology, rows]) => (
        <div key={technology} className="mastery-group">
          <h3>{techLabel(technology)}</h3>
          {rows.map((row) => (
            <div className="bar-row mastery-row" key={row.area}>
              <span>{row.area}</span>
              <progress max={row.total} value={row.solved} aria-label={`${techLabel(technology)} ${row.area} solved`} />
              <span className="muted">
                {row.solved} of {row.total} solved ({percentSolved(row)}%){row.attempted > 0 ? `, ${row.attempted} in progress` : ''}
              </span>
            </div>
          ))}
        </div>
      ))}
    </section>
  );
}

/** Tracks the learner started and has not finished, worst first, each linking to the track. */
export function WeakAreas({ rows }: { rows: TrackMastery[] }) {
  return (
    <section className="panel" aria-labelledby="weak-title">
      <h2 id="weak-title">Where to practise next</h2>
      {rows.length === 0 ? (
        <p className="muted">
          Nothing to flag yet. Tracks where you have tried questions without solving them show here.{' '}
          <a href="#/tracks">Browse tracks</a>
        </p>
      ) : (
        <ul className="weak-list">
          {rows.map(({ track, solved, attempted, total }) => (
            <li key={track.id}>
              <a className="weak-link" href={trackHref(track.id)}>{track.title}</a>
              <span className="muted">
                {attempted} tried, not solved · {solved} of {total} solved
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
