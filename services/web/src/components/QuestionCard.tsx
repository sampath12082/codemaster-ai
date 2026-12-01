import type { Status } from '../progress';
import type { Question } from '../types';
import { StatusBadge } from './StatusBadge';

const TECH_LABEL: Record<string, string> = {
  JAVA: 'Java',
  SPRING_BOOT: 'Spring Boot',
  SQL_SERVER: 'SQL Server',
  PYTHON: 'Python',
  AWS: 'AWS',
  ENGINEERING_MANAGEMENT: 'Engineering management',
};

export function techLabel(tech: string): string {
  return TECH_LABEL[tech] ?? tech;
}

export function QuestionCard({ question, status = 'todo' }: { question: Question; status?: Status }) {
  return (
    <a className={`card ${status}`} href={`#/q/${encodeURIComponent(question.id)}`}>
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
        <span>{question.type === 'CODING' ? 'Coding' : question.type.toLowerCase()}</span>
        {question.answerMode === 'WRITTEN' && <span>Written answer</span>}
      </div>
    </a>
  );
}
