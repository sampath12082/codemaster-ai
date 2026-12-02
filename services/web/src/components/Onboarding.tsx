import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { signedInEmail } from '../api';
import { questionHref } from '../navigation';
import { PATHS, recommendFor, saveOnboarding, type PathOption } from '../paths';
import type { ProgressMap } from '../progress';
import type { QuestionSummary } from '../types';
import '../tracks.css';

/**
 * First-run "Choose your path". It is a panel at the top of the library, not a modal, so the page behind stays
 * usable. Focus moves to its heading when it opens and again when the recommendation appears; Escape skips it and
 * focus goes back to the search box. The choice (or the skip) is saved, so it is shown only once.
 */
export function Onboarding({ questions, progress, onChosen, onClose }: {
  questions: QuestionSummary[];
  progress: ProgressMap;
  /** Called with the path id when a path is chosen, so the library can recommend from it. */
  onChosen: (pathId: string) => void;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<PathOption | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // Focus the heading when the panel opens and when the step changes.
  // Not scrolled into view when the learner is already down the page.
  useEffect(() => heading.current?.focus({ preventScroll: window.scrollY > 0 }), [chosen]);

  function choose(path: PathOption) {
    saveOnboarding({ email: signedInEmail(), path: path.id });
    setChosen(path);
    onChosen(path.id);
  }

  function skip() {
    if (!chosen) saveOnboarding({ email: signedInEmail(), path: null });
    onClose();
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      skip();
    }
  }

  if (chosen) {
    const next = recommendFor(chosen, questions, progress);
    return (
      <section className="onboarding" aria-labelledby="onboarding-title" onKeyDown={onKeyDown}>
        <h2 id="onboarding-title" ref={heading} tabIndex={-1}>Start with {chosen.label}</h2>
        {next ? (
          <p className="muted">A gentle first question, then the track keeps the order going.</p>
        ) : (
          <p className="muted">{chosen.blurb}.</p>
        )}
        <div className="onboarding-actions">
          {next ? (
            <a className="button" href={questionHref(next.id)}>Start: {next.title}</a>
          ) : (
            <a className="button" href="#/interview">Open mock interview</a>
          )}
          {chosen.technology && <a href="#/tracks">Browse the tracks</a>}
          <button type="button" className="secondary" onClick={onClose}>Close</button>
        </div>
      </section>
    );
  }

  return (
    <section className="onboarding" aria-labelledby="onboarding-title" onKeyDown={onKeyDown}>
      <h2 id="onboarding-title" ref={heading} tabIndex={-1}>Choose your path</h2>
      <p className="muted">Pick what you want to practise first. We will suggest a question to start with. You can change it later.</p>
      <ul className="path-grid">
        {PATHS.map((path) => (
          <li key={path.id}>
            <button type="button" onClick={() => choose(path)}>
              <strong>{path.label}</strong>
              <span className="path-blurb">{path.blurb}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="onboarding-actions">
        <button type="button" className="secondary" onClick={skip}>Skip for now</button>
        <span className="muted">Press Escape to skip.</span>
      </div>
    </section>
  );
}
