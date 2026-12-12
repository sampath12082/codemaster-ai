import { useState } from 'react';
import { api } from '../api';
import { bannerFor, caretLine, caseLabel, friendlyError, outcomeMark } from '../testResults';
import type { CompileIssueView, CustomRunResult, Notice, SubmissionResult, TestView } from '../types';

type Tab = 'all' | 'custom';

/**
 * The panel under the editor. "All cases" shows the last run (sample or submit). Hidden cases show only their
 * outcome. "Custom input" runs the learner's code on an input they type; nothing is recorded either way.
 */
export function TestResults({ questionId, code, result, busy, onRun, customInput = true }: {
  questionId: string;
  code: string;
  result: SubmissionResult | null;
  busy: boolean;
  onRun: () => void;
  /** SQL questions have no input to type, so they have no custom tab. */
  customInput?: boolean;
}) {
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<Tab>('all');

  return (
    <section className="results" aria-label="Test results">
      <div className="results-head">
        <button type="button" className="link results-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '▾' : '▸'} Test results
        </button>
        <button
          type="button"
          className="secondary"
          onClick={onRun}
          disabled={busy}
          title="Ctrl+Enter (Cmd+Enter on a Mac)"
          aria-keyshortcuts="Control+Enter Meta+Enter"
        >
          {busy ? 'Running…' : 'Run sample tests'}
        </button>
      </div>
      {open && (
        <>
          <div role="tablist" className="results-tabs">
            <button role="tab" type="button" aria-selected={tab === 'all'} onClick={() => setTab('all')}>All cases</button>
            {customInput && (
              <button role="tab" type="button" aria-selected={tab === 'custom'} onClick={() => setTab('custom')}>Custom input</button>
            )}
          </div>
          {tab === 'all' && <AllCases result={result} />}
          {customInput && tab === 'custom' && <CustomInput questionId={questionId} code={code} />}
        </>
      )}
    </section>
  );
}

function AllCases({ result }: { result: SubmissionResult | null }) {
  const [selected, setSelected] = useState<number | null>(null);
  if (!result) {
    return <p className="muted">Run the sample tests to see each case here. Submit grades every case.</p>;
  }
  const banner = bannerFor(result);
  const tests = result.tests ?? [];
  const chosen = selected === null ? null : tests[selected] ?? null;
  return (
    <div className="results-body">
      <div className={`banner ${banner.tone} results-banner`}>{banner.text}</div>
      {result.notice && <NoticeBox notice={result.notice} />}
      {result.status === 'COMPILE_ERROR' && (
        <CompileIssues issues={result.compileIssues ?? []} messages={result.compileMessages} />
      )}
      {result.status !== 'COMPILE_ERROR' && tests.length > 0 && (
        <>
          <ul className="case-list">
            {tests.map((t, i) => (
              <li key={`${t.hidden ? 'h' : 'v'}${t.number}`}>
                <button type="button" className={`case ${selected === i ? 'selected' : ''}`} onClick={() => setSelected(i)}>
                  <CaseMark test={t} />
                  {caseLabel(t.number)}{t.hidden ? ' (hidden)' : ''}
                  <span className="muted"> · {t.outcome}</span>
                </button>
              </li>
            ))}
          </ul>
          {chosen && <CaseDetail test={chosen} />}
        </>
      )}
    </div>
  );
}

function CaseMark({ test }: { test: TestView }) {
  const mark = outcomeMark(test.outcome, test.hidden);
  const text = mark.symbol === 'lock' ? 'Locked' : mark.symbol === 'pass' ? '✓' : '✕';
  return <span className={`mark ${mark.tone}`} aria-hidden="true">{text}</span>;
}

function CaseDetail({ test }: { test: TestView }) {
  if (test.hidden) {
    return (
      <div className="case-detail">
        <p>Hidden case. Its input and expected value are not shown. Result: <strong>{test.outcome}</strong>.</p>
      </div>
    );
  }
  return (
    <div className="case-detail">
      <dl>
        <dt>Input</dt><dd><code>{test.input}</code></dd>
        <dt>Your output</dt><dd><code>{test.actual ?? (test.error ? 'no value (see error)' : '—')}</code></dd>
        <dt>Expected output</dt><dd><code>{test.expected}</code></dd>
      </dl>
      {test.error && (
        <div className="case-error">
          <strong>Error{test.line ? ` on line ${test.line}` : ''}:</strong> <code>{test.error}</code>
          {test.explanation && <p>{test.explanation}</p>}
        </div>
      )}
    </div>
  );
}

function CompileIssues({ issues, messages }: { issues: CompileIssueView[]; messages: string[] }) {
  if (issues.length === 0) {
    return (
      <div className="compile-errors">
        {messages.map((m) => <pre key={m}>{m}</pre>)}
      </div>
    );
  }
  return (
    <div className="compile-errors">
      {issues.map((issue, i) => (
        <div className="compile-issue" key={`${issue.line}-${i}`}>
          <p><strong>Line {issue.line}</strong>{issue.column > 0 ? `, column ${issue.column}` : ''}: {issue.message}</p>
          {issue.sourceLine !== null && (
            <pre className="source-line">
              {issue.sourceLine}
              {caretLine(issue.column) !== null && `\n${caretLine(issue.column)}`}
            </pre>
          )}
          <p className="explain"><strong>{issue.title}.</strong> {issue.explanation}</p>
          <p className="fix">Fix: {issue.fix}</p>
          {issue.details.length > 0 && <pre>{issue.details.join('\n')}</pre>}
        </div>
      ))}
    </div>
  );
}

function NoticeBox({ notice }: { notice: Notice }) {
  return (
    <div className="notice" role="note">
      <strong>{notice.title}</strong>
      <p>{notice.explanation}</p>
      {notice.causes.length > 0 && <ul>{notice.causes.map((c) => <li key={c}>{c}</li>)}</ul>}
    </div>
  );
}

function CustomInput({ questionId, code }: { questionId: string; code: string }) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [run, setRun] = useState<CustomRunResult | null>(null);

  async function go() {
    setBusy(true);
    setError(null);
    try {
      setRun(await api.runCustom(questionId, code, input));
    } catch (err) {
      setRun(null);
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="results-body">
      <p className="muted">Type the arguments of the call, in the same form as the examples, for example <code>1234</code>. Nothing is recorded.</p>
      <label className="custom-input">
        Input
        <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={2} maxLength={500}
          aria-label="Custom input" />
      </label>
      <div className="actions">
        <button type="button" onClick={go} disabled={busy || input.trim() === ''}>{busy ? 'Running…' : 'Run custom input'}</button>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      {run && <CustomOutput run={run} />}
    </div>
  );
}

function CustomOutput({ run }: { run: CustomRunResult }) {
  if (run.status === 'COMPILE_ERROR') {
    return <CompileIssues issues={run.compileIssues} messages={run.compileMessages} />;
  }
  return (
    <div className="case-detail">
      {run.notice && <NoticeBox notice={run.notice} />}
      {run.output !== null && <p>Output: <code>{run.output}</code></p>}
      {run.error && (
        <div className="case-error">
          <strong>Error{run.line ? ` on line ${run.line}` : ''}:</strong> <code>{run.error}</code>
          {run.explanation && <p>{run.explanation}</p>}
        </div>
      )}
    </div>
  );
}
