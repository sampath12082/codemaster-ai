// Shapes returned by the CodeMaster API. Keep in step with the Java records in services/core-api.

export interface Example {
  input: string;
  output: string;
  explanation?: string | null;
}

export interface Question {
  id: string;
  technology: string;
  versions: string[];
  type: string;
  difficulty: string;
  title: string;
  skills: string[];
  objectives: string[];
  statement: string;
  signature: string | null;
  constraints: string[];
  examples: Example[];
  referenceLinks: string[];
  status: string;
  answerMode: string;
  timeLimitMinutes: number;
  quiz?: QuizView | null;
}

/** Learner view of a quiz. Options and snippet only: no answer key and no explanation before submitting. */
export interface QuizView {
  options: string[] | null;
  snippet: string | null;
}

/** A quiz answer. The shape depends on the quiz type: index, indexes, boolean or text. */
export type QuizAnswer = number | number[] | boolean | string;

export interface SubmissionResult {
  status: string;
  passedAll: boolean;
  passed: number;
  failed: number;
  compileMessages: string[];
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

export interface TokenResponse {
  token: string;
  tokenType: string;
  expiresInSeconds: number;
  refreshToken: string;
  refreshExpiresInSeconds: number;
}
