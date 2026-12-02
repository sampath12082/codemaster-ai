import type { FollowUp, ResumePlan, ResumeSummary } from '../types';

const SENIORITY_LABEL: Record<ResumePlan['seniority'], string> = {
  JUNIOR: 'Early career',
  MID: 'Mid level',
  SENIOR: 'Senior',
};

/** Follow-up prompts about the candidate's own projects, jobs and skills, grouped by where on the resume they came from. */
export function FollowUpList({ followUps, heading }: { followUps: FollowUp[]; heading: string }) {
  if (followUps.length === 0) return null;
  return (
    <section className="resume-followups" aria-labelledby="resume-followups-heading">
      <h2 id="resume-followups-heading">{heading}</h2>
      <ol>
        {followUps.map((f, i) => (
          <li key={`${f.basis}-${i}`}>
            <span className="muted">{f.basis}: {f.topic}</span>
            <p>{f.prompt}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** What the interview is built from, shown before it starts. */
export function ResumePlanPanel({ plan, starting, onStart }: { plan: ResumePlan; starting: boolean; onStart: () => void }) {
  return (
    <div className="resume-plan">
      <p>
        Built from your resume: <strong>{plan.questionIds.length} questions</strong>
        {' '}({plan.codingExerciseIds.length} coding), pitched at <strong>{SENIORITY_LABEL[plan.seniority]}</strong> level.
      </p>
      {plan.note && <p className="muted">{plan.note}</p>}
      {plan.matchedSkills.length > 0 && (
        <>
          <h2 id="resume-skills-heading">Your stack</h2>
          <ul className="chips" aria-labelledby="resume-skills-heading">
            {plan.matchedSkills.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </>
      )}
      <FollowUpList followUps={plan.followUps} heading="Discussion prompts for after the exercises" />
      <button type="button" onClick={onStart} disabled={starting}>
        {starting ? 'Starting…' : 'Start interview'}
      </button>
    </div>
  );
}

/** The sections read from the resume, so the candidate can see what the interview was based on. */
export function ResumeSummaryView({ summary }: { summary: ResumeSummary }) {
  const lists: Array<[string, string[]]> = [
    ['Technologies', summary.technologies],
    ['Projects', summary.projects.map((p) => p.title)],
    ['Experience', summary.experience.map((e) => e.title)],
    ['Education', summary.education.map((e) => e.title)],
  ];
  return (
    <dl className="resume-summary">
      {lists.filter(([, items]) => items.length > 0).map(([label, items]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{items.join(', ')}</dd>
        </div>
      ))}
    </dl>
  );
}
