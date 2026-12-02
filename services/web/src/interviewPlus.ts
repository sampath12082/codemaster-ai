// Interview v2: presets, mixed technologies, "practise my weak areas", pause and resume, and the interview history.
// Pure functions and small storage helpers only, so the rules are tested without rendering. Everything kept here
// stays in this browser for the signed-in learner (see learnerStorage.ts). Questions are never stored with their
// answers or tests: a paused interview keeps question ids and the learner's own answers, and the questions are
// fetched again on resume, so nothing hidden can end up on the device.
import { logSubmission } from './activity';
import type { InterviewConfig, InterviewReport, Scored } from './interview';
import { isRecord, learnerKey, readJson, writeJson, type Store } from './learnerStorage';
import type { ProgressMap } from './progress';
import { reviewResult, todayKey } from './review';
import { statusOf } from './progress';
import { limitSeconds, type ExtraTime } from './timing';
import { trackMasteries, weakTracks } from './mastery';
import type { Track } from './tracks';
import type { QuestionSummary, QuizAnswer } from './types';

// ---- Presets ----

export interface Preset {
  id: string;
  label: string;
  minutes: number;
  /** Technologies the questions are drawn from, in turn. Empty means every technology. */
  technologies: string[];
  difficulty: string;
  description: string;
}

export const PRESETS: Preset[] = [
  {
    id: 'java-backend-45',
    label: 'Java backend 45 min',
    minutes: 45,
    technologies: ['JAVA', 'SPRING_BOOT', 'SQL_SERVER'],
    difficulty: '',
    description: 'Java, Spring Boot and SQL Server, one shared clock.',
  },
  {
    id: 'spring-aws-60',
    label: 'Spring + AWS 60 min',
    minutes: 60,
    technologies: ['SPRING_BOOT', 'AWS'],
    difficulty: '',
    description: 'Spring Boot and AWS, one shared clock.',
  },
  {
    id: 'distributed-45',
    label: 'Distributed systems 45 min',
    minutes: 45,
    technologies: ['DISTRIBUTED_SYSTEMS', 'AWS'],
    difficulty: '',
    description: 'Microservices, distributed systems and AWS, one shared clock.',
  },
  {
    id: 'quick-20',
    label: 'Quick 20-minute warm-up',
    minutes: 20,
    technologies: [],
    difficulty: '',
    description: 'A short mixed round across every technology.',
  },
];

export const MAX_QUESTIONS = 20;

export function presetById(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}

/** The setup a preset stands for. Technologies that have no published question are left out. */
export function configForPreset(preset: Preset, available: string[], base: InterviewConfig): InterviewConfig {
  const techs = preset.technologies.length === 0 ? available : preset.technologies.filter((t) => available.includes(t));
  return {
    ...base,
    technology: techs[0] ?? base.technology,
    technologies: techs,
    difficulty: preset.difficulty,
    count: MAX_QUESTIONS,
    timing: 'wholeRound',
    targetMinutes: preset.minutes,
    focusIds: undefined,
    label: preset.label,
  };
}

/** The setup for every technology, in turn. */
export function mixedConfig(available: string[], base: InterviewConfig): InterviewConfig {
  return { ...base, technologies: available, targetMinutes: undefined, focusIds: undefined, label: 'Mixed technologies' };
}

/** The setup for one technology: any mix, target time, weak-area list or preset is cleared. */
export function singleConfig(technology: string, base: InterviewConfig): InterviewConfig {
  return { ...base, technology, technologies: undefined, targetMinutes: undefined, focusIds: undefined, label: undefined };
}

// ---- Drawing the set ----

/** The questions the setup can draw from. A weak-area list ignores technology and level. */
export function eligibleForConfig<T extends QuestionSummary>(pool: T[], config: InterviewConfig): T[] {
  if (config.focusIds) {
    const wanted = new Set(config.focusIds);
    return pool.filter((q) => wanted.has(q.id));
  }
  if (config.technologies && config.technologies.length > 0) {
    const techs = new Set(config.technologies);
    return pool.filter((q) => techs.has(q.technology) && (config.difficulty === '' || q.difficulty === config.difficulty));
  }
  return pool.filter((q) => q.technology === config.technology && (config.difficulty === '' || q.difficulty === config.difficulty));
}

function shuffle<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * A random set for the setup. With several technologies the draw takes one question from each in turn, so a large
 * technology does not crowd out a small one. With a target time, questions are added while the total of their limits
 * (with extra time) stays within it; one that does not fit is skipped and a shorter one may still fit.
 */
export function drawSet<T extends QuestionSummary>(pool: T[], config: InterviewConfig, random: () => number = Math.random): T[] {
  const eligible = eligibleForConfig(pool, config);
  let ordered: T[];
  if (!config.focusIds && config.technologies && config.technologies.length > 1) {
    const buckets = config.technologies.map((t) => shuffle(eligible.filter((q) => q.technology === t), random)).filter((b) => b.length > 0);
    ordered = [];
    for (let i = 0; buckets.some((b) => i < b.length); i++) {
      for (const b of buckets) if (i < b.length) ordered.push(b[i]);
    }
  } else {
    ordered = shuffle(eligible, random);
  }
  const cap = Math.max(0, Math.min(config.count, ordered.length));
  if (config.targetMinutes === undefined) return ordered.slice(0, cap);
  const budget = config.targetMinutes * 60;
  const picked: T[] = [];
  let used = 0;
  for (const q of ordered) {
    if (picked.length >= cap) break;
    const secs = limitSeconds(q.timeLimitMinutes, config.extraTime);
    if (used + secs > budget) continue;
    picked.push(q);
    used += secs;
  }
  if (picked.length === 0 && ordered.length > 0 && cap > 0) picked.push(ordered[0]);
  return picked;
}

/** What the setup form shows before the draw: the questions and total time of a typical draw. */
export function estimateSet(pool: QuestionSummary[], config: InterviewConfig): { questions: number; seconds: number } {
  const set = drawSet(pool, config, () => 0.5);
  return { questions: set.length, seconds: set.reduce((sum, q) => sum + limitSeconds(q.timeLimitMinutes, config.extraTime), 0) };
}

// ---- Weak areas ----

export interface WeakFocus {
  ids: string[];
  /** Plain names of the areas the questions come from. */
  areas: string[];
}

/**
 * Questions to practise: in the learner's weakest tracks (tried but not solved), the questions not yet solved, tried
 * ones first. When there are no weak tracks, the questions tried and not solved. Empty when nothing has been tried.
 */
export function weakFocus(tracks: Track[], questions: QuestionSummary[], progress: ProgressMap, limit: number = 10): WeakFocus {
  const byId = new Map(questions.map((q) => [q.id, q]));
  const ids: string[] = [];
  const areas: string[] = [];
  const add = (id: string) => {
    if (ids.length < limit && !ids.includes(id)) ids.push(id);
  };
  for (const row of weakTracks(trackMasteries(tracks, questions, progress), 5)) {
    const open = row.track.questions.filter((id) => byId.has(id) && statusOf(progress, id) !== 'solved');
    const ordered = [...open.filter((id) => statusOf(progress, id) === 'attempted'), ...open.filter((id) => statusOf(progress, id) === 'todo')];
    const before = ids.length;
    ordered.forEach(add);
    if (ids.length > before) areas.push(row.track.title);
  }
  if (ids.length === 0) {
    Object.entries(progress)
      .filter(([id, p]) => byId.has(id) && !p.solved)
      .sort((a, b) => b[1].lastAttemptAt.localeCompare(a[1].lastAttemptAt))
      .forEach(([id]) => add(id));
  }
  return { ids, areas };
}

export function weakConfig(focus: WeakFocus, base: InterviewConfig): InterviewConfig {
  return {
    ...base,
    technologies: undefined,
    targetMinutes: undefined,
    focusIds: focus.ids,
    count: Math.max(1, focus.ids.length),
    label: 'Weak areas',
  };
}

// ---- Pause and resume ----

/** The running interview, as the page keeps it. */
export interface SessionState {
  mode: InterviewConfig['timing'];
  extraTime: ExtraTime;
  queue: { id: string }[];
  index: number;
  viewSince: number;
  spentMs: Record<string, number>;
  deadline: number;
}

export interface PausedInterview {
  version: 1;
  savedAt: number;
  label: string;
  mode: InterviewConfig['timing'];
  extraTime: ExtraTime;
  ids: string[];
  index: number;
  spentMs: Record<string, number>;
  /** Time left on the clock when it stopped. */
  remainingMs: number;
  answers: Record<string, QuizAnswer>;
}

/** A paused interview is dropped after a week. */
export const PAUSE_KEEP_MS = 7 * 24 * 3_600_000;

export function pausedKey(learner: string | null): string {
  return learnerKey('interview-paused', learner);
}

/** Stops the clock: the time on the question being viewed is charged and the time left is kept. */
export function pauseSnapshot(session: SessionState, answers: Record<string, QuizAnswer>, now: number, label: string): PausedInterview {
  const current = session.queue[session.index];
  const spentMs = { ...session.spentMs };
  if (current) spentMs[current.id] = (spentMs[current.id] ?? 0) + Math.max(0, now - session.viewSince);
  return {
    version: 1,
    savedAt: now,
    label,
    mode: session.mode,
    extraTime: session.extraTime,
    ids: session.queue.map((q) => q.id),
    index: session.index,
    spentMs,
    remainingMs: Math.max(0, session.deadline - now),
    answers,
  };
}

/** Restarts the clock from the time that was left, with the questions fetched again in the saved order. */
export function resumeSession<Q extends { id: string }>(
  snapshot: PausedInterview,
  queue: Q[],
  now: number,
): SessionState & { queue: Q[] } {
  const index = Math.min(Math.max(0, snapshot.index), Math.max(0, queue.length - 1));
  return {
    mode: snapshot.mode,
    extraTime: snapshot.extraTime,
    queue,
    index,
    viewSince: now,
    spentMs: snapshot.spentMs,
    deadline: now + snapshot.remainingMs,
  };
}

function numberMap(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isRecord(value)) return out;
  for (const [k, v] of Object.entries(value)) if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[k] = v;
  return out;
}

function isAnswer(value: unknown): value is QuizAnswer {
  return typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string'
    || (Array.isArray(value) && value.every((n) => typeof n === 'number'));
}

/** Reads a stored pause. Anything of the wrong shape, or older than a week, is nothing. */
export function parsePaused(value: unknown, now: number = Date.now()): PausedInterview | null {
  if (!isRecord(value) || value.version !== 1) return null;
  const { savedAt, label, mode, extraTime, ids, index, remainingMs, answers } = value;
  if (typeof savedAt !== 'number' || now - savedAt > PAUSE_KEEP_MS) return null;
  if (mode !== 'perQuestion' && mode !== 'wholeRound') return null;
  if (typeof extraTime !== 'number' || ![1, 1.25, 1.5].includes(extraTime)) return null;
  if (!Array.isArray(ids) || ids.length === 0 || !ids.every((id) => typeof id === 'string')) return null;
  if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= ids.length) return null;
  if (typeof remainingMs !== 'number' || !Number.isFinite(remainingMs) || remainingMs < 0) return null;
  const kept: Record<string, QuizAnswer> = {};
  if (isRecord(answers)) for (const [k, v] of Object.entries(answers)) if (isAnswer(v)) kept[k] = v;
  return {
    version: 1,
    savedAt,
    label: typeof label === 'string' ? label : 'Interview',
    mode,
    extraTime: extraTime as ExtraTime,
    ids: ids as string[],
    index,
    spentMs: numberMap(value.spentMs),
    remainingMs,
    answers: kept,
  };
}

export function loadPaused(learner: string | null, store?: Store | null, now?: number): PausedInterview | null {
  return parsePaused(readJson(pausedKey(learner), store), now);
}

export function storePaused(learner: string | null, paused: PausedInterview, store?: Store | null): void {
  writeJson(pausedKey(learner), paused, store);
}

export function clearPaused(learner: string | null, store?: Store | null): void {
  // A stored null reads back as nothing.
  writeJson(pausedKey(learner), null, store);
}

// ---- History ----

export interface HistoryEntry {
  /** ISO time the interview ended. */
  at: string;
  label: string;
  score: number;
  solved: number;
  total: number;
  usedSeconds: number;
  budgetSeconds: number;
  technologies: string[];
  questions: number;
}

export const HISTORY_LIMIT = 50;

export function historyKey(learner: string | null): string {
  return learnerKey('interview-history', learner);
}

export function historyEntry(label: string, report: InterviewReport, at: Date): HistoryEntry {
  return {
    at: at.toISOString(),
    label,
    score: report.score,
    solved: report.solved,
    total: report.total,
    usedSeconds: report.usedSeconds,
    budgetSeconds: report.budgetSeconds,
    technologies: [...new Set(report.rows.map((r) => r.question.technology))],
    questions: report.rows.length,
  };
}

/** The list with one more entry at the end (oldest first), keeping the latest HISTORY_LIMIT. */
export function addHistory(list: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  return [...list, entry].slice(-HISTORY_LIMIT);
}

export function parseHistory(value: unknown): HistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const out: HistoryEntry[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const { at, label, score, solved, total, usedSeconds, budgetSeconds, technologies, questions } = raw;
    if (typeof at !== 'string' || Number.isNaN(new Date(at).getTime())) continue;
    if (typeof score !== 'number' || score < 0 || score > 100) continue;
    out.push({
      at,
      label: typeof label === 'string' ? label : 'Interview',
      score,
      solved: typeof solved === 'number' ? solved : 0,
      total: typeof total === 'number' ? total : 0,
      usedSeconds: typeof usedSeconds === 'number' ? usedSeconds : 0,
      budgetSeconds: typeof budgetSeconds === 'number' ? budgetSeconds : 0,
      technologies: Array.isArray(technologies) ? technologies.filter((t): t is string => typeof t === 'string') : [],
      questions: typeof questions === 'number' ? questions : 0,
    });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at)).slice(-HISTORY_LIMIT);
}

export function loadHistory(learner: string | null, store?: Store | null): HistoryEntry[] {
  return parseHistory(readJson(historyKey(learner), store));
}

export function storeHistory(learner: string | null, list: HistoryEntry[], store?: Store | null): void {
  writeJson(historyKey(learner), list, store);
}

export interface TrendSummary {
  count: number;
  latest: number;
  best: number;
  average: number;
  /** Latest score minus the one before it; null for a single interview. */
  change: number | null;
}

export function trendSummary(list: HistoryEntry[]): TrendSummary | null {
  if (list.length === 0) return null;
  const scores = list.map((e) => e.score);
  const latest = scores[scores.length - 1];
  return {
    count: list.length,
    latest,
    best: Math.max(...scores),
    average: Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
    change: scores.length > 1 ? latest - scores[scores.length - 2] : null,
  };
}

export interface ChartPoint {
  x: number;
  y: number;
  entry: HistoryEntry;
}

export const CHART = { width: 560, height: 220, left: 40, right: 16, top: 16, bottom: 28 } as const;
export const CHART_POINTS = 20;

/** Point positions in the SVG for the latest CHART_POINTS interviews, oldest on the left, 0 to 100 up the side. */
export function chartPoints(list: HistoryEntry[]): ChartPoint[] {
  const shown = list.slice(-CHART_POINTS);
  const w = CHART.width - CHART.left - CHART.right;
  const h = CHART.height - CHART.top - CHART.bottom;
  return shown.map((entry, i) => ({
    x: CHART.left + (shown.length === 1 ? w / 2 : (i / (shown.length - 1)) * w),
    y: CHART.top + h - (entry.score / 100) * h,
    entry,
  }));
}

/** One sentence for the chart's accessible description. */
export function trendDescription(list: HistoryEntry[]): string {
  const t = trendSummary(list);
  if (!t) return 'No interviews yet.';
  const shown = Math.min(list.length, CHART_POINTS);
  const direction = t.change === null ? '' : t.change > 0 ? `, up ${t.change} points from the one before` : t.change < 0 ? `, down ${-t.change} points from the one before` : ', the same as the one before';
  return `Scores of your last ${shown} ${shown === 1 ? 'interview' : 'interviews'}, oldest first. Latest ${t.latest} percent${direction}. Best ${t.best}, average ${t.average}.`;
}

// ---- Feeding the review queue and the activity log ----

/**
 * Records a finished interview for the learner on this device: each answered, scored question goes to the review
 * queue as a pass or a miss, and every answered question counts as a submission on today's activity calendar.
 */
export function recordInterviewActivity(learner: string | null, rows: Scored[], now: Date = new Date()): void {
  const day = todayKey(now);
  for (const r of rows) {
    if (!r.answered) continue;
    if (!r.written) reviewResult(learner, r.question.id, r.passedAll, now);
    logSubmission(learner, day);
  }
}
