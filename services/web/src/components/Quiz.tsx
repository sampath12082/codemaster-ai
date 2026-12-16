import { useEffect, useMemo, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { toggleChoice, quizTypeOf, isAnswered, displayOrder, type QuizType } from '../quiz';
import { looksLikeCode } from '../optionText';
import { choiceIndexForKey, isTypingTarget } from '../shortcuts';
import type { Question, QuizAnswer, QuizResult } from '../types';
import '../workspace.css';

interface FormProps {
  question: Question;
  value: QuizAnswer | null | undefined;
  onChange: (value: QuizAnswer) => void;
  disabled?: boolean;
  /** Enter on a chosen option submits the answer. Not called while the answer is incomplete. */
  onSubmit?: () => void;
}

/** An option's text: code in the monospace font, prose in the body font (see optionText). */
function OptionText({ text }: { text: string }) {
  return looksLikeCode(text) ? <code>{text}</code> : <span className="option-prose">{text}</span>;
}

/** One control per quiz format. The answer shape matches what the server grades. */
export function QuizForm({ question, value, onChange, disabled = false, onSubmit }: FormProps) {
  const type: QuizType | null = quizTypeOf(question);
  const options = question.quiz?.options ?? [];
  const name = `quiz-${question.id}`;
  // Kept while the question stays on screen. Values and submissions use the server's indexes, not the positions.
  const fixed = question.quiz?.fixedOrder ?? false;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new question must be shuffled even with the same count
  const order = useMemo(() => displayOrder(options.length, fixed), [question.id, options.length, fixed]);
  const picksByKey = type === 'MCQ' || type === 'OUTPUT_PREDICTION' || type === 'MULTI_SELECT';

  // Keys 1 to 4 and A to D choose the matching option, unless the learner is typing or the answer is locked.
  useEffect(() => {
    if (!picksByKey || disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target as HTMLElement | null)) return;
      const position = choiceIndexForKey(e.key, order.length);
      if (position === null) return;
      e.preventDefault();
      const index = order[position];
      if (type === 'MULTI_SELECT') onChange(toggleChoice(Array.isArray(value) ? value : [], index));
      else onChange(index);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picksByKey, disabled, order, type, value, onChange]);

  if (!type) return null;

  function onChoiceEnter(e: ReactKeyboardEvent<HTMLFieldSetElement>) {
    if (e.key !== 'Enter' || !onSubmit || disabled) return;
    const target = e.target as HTMLInputElement;
    if (target.tagName !== 'INPUT' || (target.type !== 'radio' && target.type !== 'checkbox')) return;
    if (!isAnswered(type as QuizType, value)) return;
    e.preventDefault();
    onSubmit();
  }

  return (
    <fieldset className="quiz" disabled={disabled} onKeyDown={onChoiceEnter}>
      <legend className="visually-hidden">Your answer</legend>
      {question.quiz?.snippet && <pre className="snippet">{question.quiz.snippet}</pre>}
      {picksByKey && options.length > 0 && (
        <p className="muted key-hint">Keys 1 to 4 (or A to D) choose an option. Enter submits when you have chosen.</p>
      )}

      {(type === 'MCQ' || type === 'OUTPUT_PREDICTION') && (
        <div className="choices">
          {order.map((i) => (
            <label key={i} className="choice">
              <input
                type="radio"
                name={name}
                data-option={i}
                checked={value === i}
                onChange={() => onChange(i)}
              />
              <span className="choice-text"><OptionText text={options[i]} /></span>
            </label>
          ))}
        </div>
      )}

      {type === 'MULTI_SELECT' && (
        <div className="choices">
          {order.map((i) => {
            const chosen = Array.isArray(value) ? value : [];
            return (
              <label key={i} className="choice">
                <input
                  type="checkbox"
                  name={name}
                  data-option={i}
                  checked={chosen.includes(i)}
                  onChange={() => onChange(toggleChoice(chosen, i))}
                />
                <span className="choice-text"><OptionText text={options[i]} /></span>
              </label>
            );
          })}
        </div>
      )}

      {type === 'TRUE_FALSE' && (
        <div className="choices">
          {[true, false].map((v) => (
            <label key={String(v)} className="choice">
              <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />
              <span>{v ? 'True' : 'False'}</span>
            </label>
          ))}
        </div>
      )}

      {type === 'FILL_BLANK' && (
        <label className="blank-answer">
          Your answer
          <input
            type="text"
            value={typeof value === 'string' ? value : ''}
            onChange={(e) => onChange(e.target.value)}
            autoComplete="off"
            spellCheck={false}
          />
        </label>
      )}
    </fieldset>
  );
}

/** Correct or incorrect, the correct answer and the explanation. Shown after the learner submits. */
export function QuizOutcome({ result }: { result: QuizResult }) {
  return (
    <div className={`result ${result.correct ? 'ok' : 'bad'}`} role="status">
      <strong>{result.correct ? 'Correct' : 'Incorrect'}</strong>
      {!result.correct && result.correctAnswers.length > 0 && (
        <span>Correct answer: {result.correctAnswers.join('; ')}</span>
      )}
      <p className="explanation">{result.explanation}</p>
    </div>
  );
}
