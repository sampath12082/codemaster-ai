import type { AssessmentReport, ReportEntry } from '../report';
import { skillLabel } from '../report';
import { formatSeconds } from '../timing';
import { techLabel } from './QuestionCard';
import { ReferenceSolution } from './ReferenceSolution';

const LEVEL_LABELS: Record<string, string> = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' };

/**
 * The part of the after-assessment report below the score: the overall picture, then each question with its
 * notes (or its skills and objectives when no notes apply). Headings keep the order h2, h3, h4.
 */
export function AssessmentReportView({ model }: { model: AssessmentReport }) {
  const { overview, entries } = model;
  return (
    <>
      <section className="report-section" aria-labelledby="report-overall">
        <h2 id="report-overall">Overall</h2>
        <div className="report-grid">
          <div className="report-card">
            <h3>Skills shown</h3>
            {overview.demonstrated.length > 0 ? (
              <SkillList skills={overview.demonstrated} />
            ) : (
              <p className="muted">No question was passed, so no skill is shown yet.</p>
            )}
          </div>
          <div className="report-card">
            <h3>Skills not shown</h3>
            {overview.notDemonstrated.length > 0 ? (
              <SkillList skills={overview.notDemonstrated} />
            ) : (
              <p className="muted">Every skill that was attempted was shown.</p>
            )}
          </div>
          <div className="report-card">
            <h3>Difficulty mix</h3>
            <ul className="plain-list">
              {overview.difficulty.map((row) => (
                <li key={row.level}>
                  {LEVEL_LABELS[row.level] ?? row.level}: {row.count} {row.count === 1 ? 'question' : 'questions'}, {row.passed} passed
                </li>
              ))}
            </ul>
          </div>
          <div className="report-card">
            <h3>Not assessed by this set</h3>
            {overview.notAssessed.length > 0 ? (
              <details>
                <summary>
                  {overview.notAssessed.length} other {overview.notAssessed.length === 1 ? 'skill' : 'skills'}
                </summary>
                <SkillList skills={overview.notAssessed} />
              </details>
            ) : (
              <p className="muted">This set touched every skill in the catalogue for this technology.</p>
            )}
          </div>
        </div>
        <p className="muted report-caveat">
          The interview does not test design discussion, debugging code you did not write, or how you explain
          trade-offs. A pass means the tests passed, not that the solution is the only good one.
        </p>
      </section>

      <section className="report-section" aria-labelledby="report-questions">
        <h2 id="report-questions">Questions</h2>
        <ul className="report report-list">
          {entries.map((e) => (
            <QuestionEntry key={e.id} entry={e} />
          ))}
        </ul>
      </section>
    </>
  );
}

function QuestionEntry({ entry: e }: { entry: ReportEntry }) {
  return (
    <li>
      <div className="report-head">
        <span className={`report-status ${e.passed ? 'tone-ok' : e.answered && e.scored ? 'tone-bad' : 'tone-muted'}`}>
          {e.result}
        </span>
        <span className="time-used">Time {formatSeconds(e.usedSeconds)} of {formatSeconds(e.limitSeconds)}</span>
      </div>
      <h3 className="report-title"><a href={`#/q/${encodeURIComponent(e.id)}`}>{e.title}</a></h3>
      <p className="muted report-meta">
        {techLabel(e.technology)} · {LEVEL_LABELS[e.difficulty] ?? e.difficulty}
      </p>
      {e.explanation && <p className="explanation">{e.explanation}</p>}
      {e.explanation && !e.passed && e.correctAnswers.length > 0 && (
        <p className="muted">Correct answer: {e.correctAnswers.join('; ')}</p>
      )}
      {e.modelAnswer && (
        <>
          <p className="muted">Written answer, not scored. Model answer:</p>
          <pre className="example">{e.modelAnswer}</pre>
        </>
      )}
      {e.notice && <p className="report-notice">{e.notice}</p>}
      {e.passed && e.referenceAvailable && <ReferenceSolution questionId={e.id} />}
      {e.notes ? (
        <div className="report-notes">
          <h4>What it probes</h4>
          <p>{e.notes.probes}</p>
          <h4>Concepts assessed</h4>
          <SkillList skills={e.notes.concepts} />
          <h4>Complexity</h4>
          <dl className="complexity">
            <dt>Time</dt>
            <dd><code>{e.notes.timeComplexity}</code></dd>
            <dt>Space</dt>
            <dd><code>{e.notes.spaceComplexity}</code></dd>
          </dl>
          <h4>Edge cases</h4>
          <ul className="plain-list">
            {e.notes.edgeCases.map((x) => <li key={x}>{x}</li>)}
          </ul>
          <h4>Follow-up questions</h4>
          <ol className="plain-list">
            {e.notes.followUps.map((x) => <li key={x}>{x}</li>)}
          </ol>
        </div>
      ) : (
        <div className="report-notes">
          <h4>Covers</h4>
          {e.concepts.length > 0 ? <SkillList skills={e.concepts} /> : <p className="muted">No skills are listed.</p>}
          {e.objectives.length > 0 && (
            <>
              <h4>Objectives</h4>
              <ul className="plain-list">
                {e.objectives.map((x) => <li key={x}>{x}</li>)}
              </ul>
            </>
          )}
        </div>
      )}
    </li>
  );
}

function SkillList({ skills }: { skills: string[] }) {
  return (
    <ul className="chip-list">
      {skills.map((s) => <li key={s} className="chip">{skillLabel(s)}</li>)}
    </ul>
  );
}
