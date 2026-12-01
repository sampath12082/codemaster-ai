import { toggleChoice, quizTypeOf, type QuizType } from '../quiz';
import type { Question, QuizAnswer, QuizResult } from '../types';

interface FormProps {
  question: Question;
  value: QuizAnswer | null | undefined;
  onChange: (value: QuizAnswer) => void;
  disabled?: boolean;
}

/** One control per quiz format. The answer shape matches what the server grades. */
export function QuizForm({ question, value, onChange, disabled = false }: FormProps) {
  const type: QuizType | null = quizTypeOf(question);
  if (!type) return null;
  const options = question.quiz?.options ?? [];
  const name = `quiz-${question.id}`;

  return (
    <fieldset className="quiz" disabled={disabled}>
      <legend className="visually-hidden">Your answer</legend>
      {question.quiz?.snippet && <pre className="snippet">{question.quiz.snippet}</pre>}

      {(type === 'MCQ' || type === 'OUTPUT_PREDICTION') && (
        <div className="choices">
          {options.map((option, i) => (
            <label key={i} className="choice">
              <input
                type="radio"
                name={name}
                checked={value === i}
                onChange={() => onChange(i)}
              />
              <span><code>{option}</code></span>
            </label>
          ))}
        </div>
      )}

      {type === 'MULTI_SELECT' && (
        <div className="choices">
          {options.map((option, i) => {
            const chosen = Array.isArray(value) ? value : [];
            return (
              <label key={i} className="choice">
                <input
                  type="checkbox"
                  name={name}
                  checked={chosen.includes(i)}
                  onChange={() => onChange(toggleChoice(chosen, i))}
                />
                <span><code>{option}</code></span>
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
