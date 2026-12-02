import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, setSession } from './api';
import { FollowUpList, ResumePlanPanel, ResumeSummaryView } from './components/ResumePlan';
import { pickPresetSet } from './interview';
import {
  clientFileProblem,
  hasStashedLaunchToken,
  isAlert,
  launchTokenFromHash,
  MAX_RESUME_BYTES,
  resumeIdFromHash,
  stashLaunchToken,
  statusText,
  takeStashedLaunchToken,
  type ResumeState,
} from './resume';
import type { ResumePlan, ResumeSummary } from './types';

function memoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
}

describe('resume status text', () => {
  it('says what is happening in the words the page shows', () => {
    expect(statusText({ kind: 'scanning' })).toBe('Scanning Resume...');
    expect(statusText({ kind: 'rejected', reason: 'The PDF contains active content (/JavaScript), which is not allowed.' }))
      .toBe('Security Check Failed: The PDF contains active content (/JavaScript), which is not allowed.');
    expect(statusText({ kind: 'verified' })).toBe('Resume Verified — Starting Interview');
    expect(statusText({ kind: 'planning' })).toBe('Resume Verified — Starting Interview');
    expect(statusText({ kind: 'error', message: 'Could not reach CodeMaster.' })).toBe('Could not reach CodeMaster.');
    expect(statusText({ kind: 'idle' })).toBe('');
  });

  it('announces failures as alerts and progress politely', () => {
    const states: ResumeState[] = [
      { kind: 'idle' }, { kind: 'scanning' }, { kind: 'verified' }, { kind: 'planning' },
      { kind: 'rejected', reason: 'x' }, { kind: 'error', message: 'x' },
    ];
    expect(states.filter(isAlert).map((s) => s.kind)).toEqual(['rejected', 'error']);
  });
});

describe('file checks before upload', () => {
  it('accepts pdf and docx in any case', () => {
    expect(clientFileProblem({ name: 'cv.pdf', size: 10 })).toBeNull();
    expect(clientFileProblem({ name: 'CV.DOCX', size: 10 })).toBeNull();
  });

  it('refuses other types, empty files and files over 5 MB', () => {
    for (const name of ['cv.doc', 'cv.txt', 'cv.rtf', 'setup.exe', 'bundle.zip', 'cv.pdf.exe', 'cv']) {
      expect(clientFileProblem({ name, size: 10 })).toBe('Only .pdf and .docx resumes are accepted.');
    }
    expect(clientFileProblem({ name: 'cv.pdf', size: 0 })).toBe('The file is empty.');
    expect(clientFileProblem({ name: 'cv.pdf', size: MAX_RESUME_BYTES })).toBeNull();
    expect(clientFileProblem({ name: 'cv.pdf', size: MAX_RESUME_BYTES + 1 })).toBe('The resume is larger than 5 MB.');
  });
});

describe('portal link', () => {
  it('reads the token and the resume id from the hash', () => {
    expect(launchTokenFromHash('#/resume-interview?token=abc_-123')).toBe('abc_-123');
    expect(launchTokenFromHash('#/resume-interview')).toBe('');
    expect(resumeIdFromHash('#/resume-interview?resume=0b1c')).toBe('0b1c');
    expect(resumeIdFromHash('#/resume-interview?token=abc')).toBe('');
  });

  it('keeps the token for one use while the learner signs in', () => {
    const storage = memoryStorage();
    expect(hasStashedLaunchToken(storage)).toBe(false);
    stashLaunchToken('tok-1', storage);
    expect(hasStashedLaunchToken(storage)).toBe(true);
    expect(takeStashedLaunchToken(storage)).toBe('tok-1');
    expect(takeStashedLaunchToken(storage)).toBe('');
    expect(hasStashedLaunchToken(storage)).toBe(false);
  });

  it('does not fail when the browser refuses storage', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    const broken = { getItem: blocked, setItem: blocked, removeItem: blocked };
    expect(() => stashLaunchToken('t', broken)).not.toThrow();
    expect(takeStashedLaunchToken(broken)).toBe('');
    expect(hasStashedLaunchToken(broken)).toBe(false);
  });
});

const plan: ResumePlan = {
  seniority: 'SENIOR',
  matchedSkills: ['Java', 'Spring Boot', 'Kafka'],
  questionIds: ['q-b', 'q-a', 'q-gone'],
  codingExerciseIds: ['q-a'],
  followUps: [
    { topic: 'Ledger Service', prompt: 'Walk me through "Ledger Service".', basis: 'Project' },
    { topic: 'Kafka', prompt: 'You list Kafka. Where have you used it in anger?', basis: 'Skill' },
  ],
  note: null,
};

describe('resume interview launch', () => {
  it('draws the planned questions in the plan order and skips ones that are gone', () => {
    const pool = [{ id: 'q-a' }, { id: 'q-b' }, { id: 'q-c' }] as Parameters<typeof pickPresetSet>[0];
    expect(pickPresetSet(pool, plan.questionIds).map((q) => q.id)).toEqual(['q-b', 'q-a']);
    expect(pickPresetSet(pool, [])).toEqual([]);
  });

  it('shows what the interview is built from and a start button', () => {
    const html = renderToStaticMarkup(createElement(ResumePlanPanel, { plan, starting: false, onStart: () => {} }));
    expect(html).toContain('<strong>3 questions</strong>');
    expect(html).toContain('(1 coding)');
    expect(html).toContain('Senior');
    for (const skill of plan.matchedSkills) expect(html).toContain(`<li>${skill}</li>`);
    expect(html).toContain('Walk me through &quot;Ledger Service&quot;.');
    expect(html).toContain('>Start interview</button>');
    expect(html).not.toContain('disabled');
  });

  it('disables the start button while the questions load', () => {
    const html = renderToStaticMarkup(createElement(ResumePlanPanel, { plan, starting: true, onStart: () => {} }));
    expect(html).toContain('disabled');
    expect(html).toContain('Starting');
  });

  it('shows the planner note when no technology was recognised', () => {
    const html = renderToStaticMarkup(createElement(ResumePlanPanel, {
      plan: { ...plan, matchedSkills: [], note: 'No technologies were recognised in the resume, so a general Java set was chosen.' },
      starting: false,
      onStart: () => {},
    }));
    expect(html).toContain('general Java set');
    expect(html).not.toContain('Your stack');
  });

  it('escapes resume text instead of treating it as markup', () => {
    const html = renderToStaticMarkup(createElement(FollowUpList, {
      heading: 'Prompts',
      followUps: [{ topic: '<img src=x onerror=alert(1)>', prompt: '<script>alert(1)</script>', basis: 'Project' }],
    }));
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
  });

  it('renders nothing for an empty follow-up list', () => {
    expect(renderToStaticMarkup(createElement(FollowUpList, { heading: 'Prompts', followUps: [] }))).toBe('');
  });

  it('summarises the sections read from the resume and skips empty ones', () => {
    const summary: ResumeSummary = {
      skills: ['Java'], technologies: ['Java', 'Kafka'], yearsOfExperience: 9,
      projects: [{ title: 'Ledger Service', details: [] }], experience: [], education: [],
    };
    const html = renderToStaticMarkup(createElement(ResumeSummaryView, { summary }));
    expect(html).toContain('Java, Kafka');
    expect(html).toContain('Ledger Service');
    expect(html).not.toContain('Experience');
    expect(html).not.toContain('Education');
  });
});

describe('resume API calls', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubFetch(status: number, body: unknown) {
    const calls: Array<{ path: string; init: RequestInit }> = [];
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('fetch', async (path: string, init: RequestInit) => {
      calls.push({ path, init });
      return new Response(JSON.stringify(body), { status });
    });
    setSession({ token: 't', tokenType: 'Bearer', expiresInSeconds: 60, refreshToken: 'r', refreshExpiresInSeconds: 60 });
    return calls;
  }

  it('uploads the file as multipart without forcing a JSON content type', async () => {
    const calls = stubFetch(201, { resumeId: 'r1', status: 'VERIFIED', summary: null });
    const file = new File(['%PDF-1.7'], 'cv.pdf', { type: 'application/pdf' });
    const result = await api.ingestResume(file);

    expect(result.resumeId).toBe('r1');
    expect(calls[0].path).toBe('/api/v1/resumes/ingest');
    expect(calls[0].init.method).toBe('POST');
    expect(calls[0].init.body).toBeInstanceOf(FormData);
    expect(((calls[0].init.body as FormData).get('file') as File).name).toBe('cv.pdf');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers['Content-Type']).toBeUndefined();
    expect(headers.Authorization).toBe('Bearer t');
  });

  it('turns a failed security check into an error carrying the reason and code', async () => {
    stubFetch(422, { error: 'The file is not a real PDF (its content does not start with a PDF header).', code: 'SCAN_REJECTED', status: 'REJECTED' });
    const file = new File(['MZ'], 'cv.pdf');
    await expect(api.ingestResume(file)).rejects.toMatchObject({
      status: 422,
      code: 'SCAN_REJECTED',
      message: 'The file is not a real PDF (its content does not start with a PDF header).',
    });
    await expect(api.ingestResume(file)).rejects.toBeInstanceOf(ApiError);
  });

  it('claims a portal link and builds the interview with JSON bodies', async () => {
    const calls = stubFetch(200, { id: 'r1' });
    await api.claimResume('tok');
    await api.startResumeInterview('r1');
    expect(calls[0].path).toBe('/api/v1/resumes/claim');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ token: 'tok' });
    expect((calls[0].init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
    expect(calls[1].path).toBe('/api/v1/resumes/r1/interview');
  });
});
