// Shapes returned by the CodeMaster API. Keep in step with the Java records in services/core-api.

export interface Example {
  input: string;
  output: string;
  explanation?: string | null;
}

/**
 * The light view from GET /api/v1/questions/summaries: what the list, filters, sidebar, interview pool and
 * progress use. The statement, examples, options and links come only with the full {@link Question}.
 */
export interface QuestionSummary {
  id: string;
  technology: string;
  type: string;
  difficulty: string;
  title: string;
  skills: string[];
  answerMode: string;
  timeLimitMinutes: number;
}

/** The full question from GET /api/v1/questions/{id}. */
export interface Question extends QuestionSummary {
  versions: string[];
  status: string;
  objectives: string[];
  statement: string;
  signature: string | null;
  constraints: string[];
  examples: Example[];
  referenceLinks: string[];
  quiz?: QuizView | null;
}

/** Learner view of a quiz. Options and snippet only: no answer key and no explanation before submitting. */
export interface QuizView {
  options: string[] | null;
  snippet: string | null;
  /** The text refers to options by position, so they must be shown in this order. */
  fixedOrder?: boolean;
}

/** A quiz answer. The shape depends on the quiz type: index, indexes, boolean or text. */
export type QuizAnswer = number | number[] | boolean | string;

/**
 * Reviewer notes for the after-assessment report. The server sends them only after the learner has submitted
 * the question (403 ASSESSMENT_LOCKED before that, 404 NO_ASSESSMENT when none are written).
 */
/** One possible answer to a coding question, served only after the learner has passed it. */
export interface ReferenceSolution {
  language: string;
  code: string;
}

export interface AssessmentNotes {
  probes: string;
  concepts: string[];
  timeComplexity: string;
  spaceComplexity: string;
  edgeCases: string[];
  followUps: string[];
}

/** A compile error in the learner's code, located and explained. */
export interface CompileIssueView {
  line: number;
  column: number;
  message: string;
  details: string[];
  sourceLine: string | null;
  title: string;
  explanation: string;
  fix: string;
}

/** Position of a compile error, for the editor to underline. */
export interface Diagnostic {
  line: number;
  column: number;
  message: string;
}

/**
 * One test. Visible tests carry their details. Hidden tests carry only the number and the outcome label:
 * the server never sends their input, value or error.
 */
export interface TestView {
  hidden: boolean;
  number: number;
  outcome: string;
  input: string | null;
  expected: string | null;
  actual: string | null;
  error: string | null;
  line: number | null;
  explanation: string | null;
}

/** A run-level notice: what happened and likely causes. */
export interface Notice {
  title: string;
  explanation: string;
  causes: string[];
}

export interface SubmissionResult {
  status: string;
  passedAll: boolean;
  passed: number;
  failed: number;
  compileMessages: string[];
  compileIssues?: CompileIssueView[];
  diagnostics?: Diagnostic[];
  tests?: TestView[];
  notice?: Notice | null;
}

export interface CustomRunResult {
  status: string;
  output: string | null;
  error: string | null;
  line: number | null;
  explanation: string | null;
  compileIssues: CompileIssueView[];
  diagnostics: Diagnostic[];
  compileMessages: string[];
  notice: Notice | null;
}

/** Result of a quiz submission: the correct answers and explanation are included because the learner submitted. */
export interface QuizResult extends SubmissionResult {
  correct: boolean;
  correctAnswers: string[];
  explanation: string;
}

/** Result of saving a written answer: the model answer is revealed only now, after the learner submitted. */
export interface WrittenSubmitted {
  answerId: number;
  modelAnswer: string;
}

export type SelfVerdict = 'MET' | 'PARTLY_MET' | 'NOT_MET';

export interface QuestionProgress {
  solved: boolean;
  attempts: number;
  lastPassed: boolean;
  firstSolvedAt: string | null;
  lastAttemptAt: string;
}

export interface Dashboard {
  currentStreak: number;
  longestStreak: number;
  questions: Record<string, QuestionProgress>;
}

/** The signed-in learner's account, from GET /api/v1/account. */
export interface AccountProfile {
  email: string;
  displayName: string;
  createdAt: string;
  activeSessions: number;
}

export interface SignIn {
  at: string;
  device: string;
}

export interface TokenResponse {
  token: string;
  tokenType: string;
  expiresInSeconds: number;
  refreshToken: string;
  refreshExpiresInSeconds: number;
}

// ---- Resume-based interviews ----

export interface ResumeEntry {
  title: string;
  details: string[];
}

/** What was read from the resume. Shown to the learner so they can see what the interview is based on. */
export interface ResumeSummary {
  skills: string[];
  technologies: string[];
  experience: ResumeEntry[];
  projects: ResumeEntry[];
  education: ResumeEntry[];
  yearsOfExperience: number;
}

export type ResumeStatus = 'PENDING' | 'VERIFIED' | 'REJECTED';

export interface ResumeView {
  id: string;
  status: ResumeStatus;
  reason: string | null;
  mimeType: string;
  sizeBytes: number;
  summary: ResumeSummary | null;
  createdAt: string;
}

export interface ResumeIngested {
  resumeId: string;
  status: ResumeStatus;
  summary: ResumeSummary | null;
}

export interface FollowUp {
  topic: string;
  prompt: string;
  basis: 'Project' | 'Experience' | 'Skill';
}

export interface ResumePlan {
  seniority: 'JUNIOR' | 'MID' | 'SENIOR';
  matchedSkills: string[];
  questionIds: string[];
  codingExerciseIds: string[];
  followUps: FollowUp[];
  note: string | null;
}

export interface ResumeInterview {
  id: string;
  resumeId: string;
  plan: ResumePlan;
  createdAt: string;
}
