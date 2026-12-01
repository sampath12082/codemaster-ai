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
}

export interface SubmissionResult {
  status: string;
  passedAll: boolean;
  passed: number;
  failed: number;
  compileMessages: string[];
}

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
