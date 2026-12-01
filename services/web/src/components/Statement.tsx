import { describeParams, parseSignature } from '../signature';
import { examplesTable, inlineParts, statementBlocks } from '../statement';
import type { Question } from '../types';

/**
 * The statement laid out in sections: the problem text, its rules as a bullet list, the function (signature,
 * return type and parameters), the examples as a table where the inputs allow, and the constraints.
 * Every value is rendered as text. Only backticks turn into code, never HTML.
 */
export function Statement({ question, headingLevel = 2 }: { question: Question; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 3 ? 'h3' : 'h2';
  const blocks = statementBlocks(question.statement);
  const shape = parseSignature(question.signature, question.technology);
  const table = examplesTable(question.examples);

  let sawParagraph = false;
  let sawList = false;

  return (
    <div className="statement-body">
      {blocks.map((block, i) => {
        if (block.kind === 'paragraph') {
          const heading = sawParagraph ? null : <Heading>Problem</Heading>;
          sawParagraph = true;
          return (
            <div key={i} className="statement-section">
              {heading}
              <p>{renderInline(block.text)}</p>
            </div>
          );
        }
        const heading = sawList ? null : <Heading>Rules</Heading>;
        sawList = true;
        return (
          <div key={i} className="statement-section">
            {heading}
            <ul className="rules">
              {block.items.map((item, j) => <li key={j}>{renderInline(item)}</li>)}
            </ul>
          </div>
        );
      })}

      {question.signature && (
        <section className="statement-section" aria-labelledby={`fn-${question.id}`}>
          <Heading id={`fn-${question.id}`}>Function</Heading>
          <div className="signature"><code>{question.signature}</code></div>
          {shape && (
            <>
              <p className="function-returns">Returns <code>{shape.returnType ?? 'not stated'}</code></p>
              <p className="function-params">Parameters: {describeParams(shape.params)}</p>
            </>
          )}
        </section>
      )}

      {question.examples.length > 0 && (
        <section className="statement-section">
          <Heading>Examples</Heading>
          {table ? (
            <div className="table-wrap">
              <table className="examples-table">
                <caption className="visually-hidden">Examples: inputs and expected output</caption>
                <thead>
                  <tr>{table.columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
                </thead>
                <tbody>
                  {table.rows.map((row, r) => (
                    <tr key={r}>
                      {row.map((cell, c) => <td key={c}><code>{cell}</code></td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            question.examples.map((ex, i) => (
              <pre className="example" key={i}>
                <strong>Input</strong> {ex.input}{'\n'}
                <strong>Output</strong> {ex.output}
                {ex.explanation && `\nExplanation: ${ex.explanation}`}
              </pre>
            ))
          )}
        </section>
      )}

      {question.constraints.length > 0 && (
        <section className="statement-section">
          <Heading>Constraints</Heading>
          <ul className="constraints">
            {question.constraints.map((c) => <li key={c}><code>{c}</code></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}

function renderInline(text: string) {
  return inlineParts(text).map((part, i) => (part.code ? <code key={i}>{part.text}</code> : <span key={i}>{part.text}</span>));
}
