import { formatLabel } from '../quiz';
import type { Status } from '../progress';
import type { QuestionSummary } from '../types';
import { BookmarkButton } from './BookmarkButton';
import { preloadEditor } from './Editor';
import { StatusBadge } from './StatusBadge';

const TECH_LABEL: Record<string, string> = {
  JAVA: 'Java',
  SPRING_BOOT: 'Spring Boot',
  SQL_SERVER: 'SQL Server',
  PYTHON: 'Python',
  AWS: 'AWS',
  ENGINEERING_MANAGEMENT: 'Engineering management',
  DISTRIBUTED_SYSTEMS: 'Microservices and distributed systems',
  SOLUTION_ARCHITECTURE: 'Solution architecture',
};

export function techLabel(tech: string): string {
  return TECH_LABEL[tech] ?? tech;
}

export function QuestionCard({ question, status = 'todo', compact = false, bookmarked = false, hasNote = false, onToggleBookmark }: {
  question: QuestionSummary;
  status?: Status;
  /** One line per question: title, technology, level, time and status. */
  compact?: boolean;
  bookmarked?: boolean;
  /** The learner has written a note on this question. */
  hasNote?: boolean;
  /** When given, the card carries a star button beside its link. */
  onToggleBookmark?: () => void;
}) {
  const card = (
    <CardLink question={question} status={status} compact={compact} hasNote={hasNote} wrapped={onToggleBookmark !== undefined} />
  );
  if (!onToggleBookmark) return card;
  return (
    <div className="card-wrap">
      {card}
      <BookmarkButton title={question.title} pressed={bookmarked} onToggle={onToggleBookmark} />
    </div>
  );
}

function CardLink({ question, status, compact, hasNote, wrapped }: {
  question: QuestionSummary;
  status: Status;
  compact: boolean;
  hasNote: boolean;
  wrapped: boolean;
}) {
  // Hovering or focusing a card is a good hint that the learner is about to open it: the editor is fetched then.
  if (compact) {
    return (
      <a
        className={`card compact ${status}${wrapped ? ' wrapped' : ''}`}
        href={`#/q/${encodeURIComponent(question.id)}`}
        onMouseEnter={preloadEditor}
        onFocus={preloadEditor}
      >
        <h3>{question.title}</h3>
        <span className="tech">{techLabel(question.technology)}</span>
        <span className={`pill ${question.difficulty.toLowerCase()}`}>{question.difficulty.toLowerCase()}</span>
        <span className="time-limit">{question.timeLimitMinutes} min</span>
        <StatusBadge status={status} />
        {hasNote && <span className="chip">Note</span>}
      </a>
    );
  }
  return (
    <a
      className={`card ${status}${wrapped ? ' wrapped' : ''}`}
      href={`#/q/${encodeURIComponent(question.id)}`}
      onMouseEnter={preloadEditor}
      onFocus={preloadEditor}
    >
      <div className="card-top">
        <span className="tech">{techLabel(question.technology)}</span>
        <span className={`pill ${question.difficulty.toLowerCase()}`}>{question.difficulty.toLowerCase()}</span>
        <span className="time-limit">{question.timeLimitMinutes} min</span>
        <StatusBadge status={status} />
      </div>
      <h3>{question.title}</h3>
      <div className="chips">
        {question.skills.slice(0, 4).map((s) => (
          <span className="chip" key={s}>{s}</span>
        ))}
      </div>
      <div className="card-foot">
        <span>{formatLabel(question)}</span>
        {hasNote && <span className="chip">Note</span>}
      </div>
    </a>
  );
}
