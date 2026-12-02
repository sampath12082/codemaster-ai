import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { Interview } from './Interview';
import { ResumeSummaryView } from '../components/ResumePlan';
import {
  clientFileProblem,
  isAlert,
  launchTokenFromHash,
  resumeIdFromHash,
  statusText,
  takeStashedLaunchToken,
  type ResumeState,
} from '../resume';
import type { ResumePlan, ResumeSummary, ResumeView } from '../types';
import '../resume.css';

// Failures that mean "this file was not accepted", whether the scan or an earlier check said so.
const REFUSAL_CODES = new Set(['SCAN_REJECTED', 'UNSUPPORTED_FILE_TYPE', 'INVALID_FILENAME', 'FILE_TOO_LARGE', 'EMPTY_FILE']);

// A portal link works once. React runs effects twice in development, so the claim is made once per token.
const claims = new Map<string, Promise<ResumeView>>();
function claimOnce(token: string): Promise<ResumeView> {
  let claim = claims.get(token);
  if (!claim) {
    claim = api.claimResume(token);
    claims.set(token, claim);
  }
  return claim;
}

export function ResumeInterview({ hash }: { hash: string }) {
  const [state, setState] = useState<ResumeState>({ kind: 'idle' });
  const [summary, setSummary] = useState<ResumeSummary | null>(null);
  const [plan, setPlan] = useState<ResumePlan | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // The portal link's token (or resume id) is read once and removed from the address bar and history.
  const [launch] = useState(() => {
    const token = launchTokenFromHash(hash) || takeStashedLaunchToken();
    const resumeId = resumeIdFromHash(hash);
    if (launchTokenFromHash(hash) || resumeId) window.history.replaceState(null, '', '#/resume-interview');
    return { token, resumeId };
  });

  function refused(err: unknown): ResumeState {
    if (err instanceof ApiError && err.code && REFUSAL_CODES.has(err.code)) return { kind: 'rejected', reason: err.message };
    if (err instanceof ApiError && err.code === 'LAUNCH_TOKEN_INVALID') return { kind: 'error', message: err.message };
    return { kind: 'error', message: (err as Error).message };
  }

  // A verified resume leads straight to its interview.
  async function begin(resume: ResumeView) {
    if (resume.status === 'REJECTED') {
      setState({ kind: 'rejected', reason: resume.reason ?? 'The resume did not pass the security check.' });
      return;
    }
    if (resume.status !== 'VERIFIED') {
      setState({ kind: 'scanning' });
      return;
    }
    setSummary(resume.summary);
    setState({ kind: 'planning' });
    try {
      setPlan((await api.startResumeInterview(resume.id)).plan);
      setState({ kind: 'verified' });
    } catch (err) {
      setState(refused(err));
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function fromPortal() {
      try {
        const resume = launch.token ? await claimOnce(launch.token) : await api.resume(launch.resumeId);
        if (!cancelled) await begin(resume);
      } catch (err) {
        if (!cancelled) setState(refused(err));
      }
    }
    if (launch.token || launch.resumeId) {
      setState({ kind: 'scanning' });
      void fromPortal();
    }
    return () => {
      cancelled = true;
    };
    // The launch values never change; begin only uses setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function upload(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setState({ kind: 'rejected', reason: 'Choose a .pdf or .docx resume first.' });
      return;
    }
    const problem = clientFileProblem(file);
    if (problem) {
      setState({ kind: 'rejected', reason: problem });
      return;
    }
    setState({ kind: 'scanning' });
    setSummary(null);
    try {
      const ingested = await api.ingestResume(file);
      await begin({
        id: ingested.resumeId,
        status: ingested.status,
        reason: null,
        mimeType: '',
        sizeBytes: file.size,
        summary: ingested.summary,
        createdAt: '',
      });
    } catch (err) {
      setState(refused(err));
    }
  }

  if (plan && state.kind === 'verified') return <Interview preset={plan} />;

  const busy = state.kind === 'scanning' || state.kind === 'planning';
  const text = statusText(state);
  const alert = isAlert(state);

  return (
    <section className="resume-interview">
      <h1>Resume-based interview</h1>
      <p className="muted">
        Upload your resume and the interview is built around your own stack and projects. Every file is scanned for
        malware, macros and active content before it is stored. Only .pdf and .docx files up to 5 MB are accepted.
      </p>

      <div role="status" aria-live="polite" className="resume-status">{!alert ? text : ''}</div>
      {alert && <p role="alert" className="error resume-status">{text}</p>}

      {summary && <ResumeSummaryView summary={summary} />}

      {!busy && !(summary && state.kind === 'verified') && (
        <form className="resume-upload" onSubmit={upload}>
          <label htmlFor="resume-file">Resume (.pdf or .docx, up to 5 MB)</label>
          <input
            id="resume-file"
            ref={fileInput}
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <button type="submit">Upload and scan</button>
        </form>
      )}
    </section>
  );
}
