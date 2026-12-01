import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import { bannerFor, caretLine, caseLabel, friendlyError, outcomeMark } from './testResults';

describe('friendlyError', () => {
  it('explains a network failure', () => {
    expect(friendlyError(new ApiError(0, 'Failed to fetch'))).toMatch(/Could not reach CodeMaster/);
  });

  it('asks for sign-in again when the session has expired', () => {
    expect(friendlyError(new ApiError(401, 'Unauthorized'))).toMatch(/session has expired/);
  });

  it('says the grader is unavailable, and that nothing was recorded', () => {
    const text = friendlyError(new ApiError(503, 'the grader is not available', 'GRADER_UNAVAILABLE'));
    expect(text).toMatch(/grader is unavailable/);
    expect(text).toMatch(/nothing was recorded/);
  });

  it('keeps the server message for an unsupported question', () => {
    expect(friendlyError(new ApiError(400, 'X is SQL, which the runner cannot grade yet', 'UNSUPPORTED_QUESTION')))
      .toBe('X is SQL, which the runner cannot grade yet');
  });

  it('hides raw server errors behind a plain message', () => {
    expect(friendlyError(new ApiError(500, 'Internal Server Error'))).toMatch(/on our side/);
    expect(friendlyError(new Error('boom'))).toBe('boom');
  });
});

describe('caretLine', () => {
  it('points at the column', () => {
    expect(caretLine(5)).toBe('    ^');
    expect(caretLine(1)).toBe('^');
  });

  it('has no caret when the column is unknown', () => {
    expect(caretLine(0)).toBeNull();
  });
});

describe('bannerFor', () => {
  it('shows a compilation error for a compile failure', () => {
    expect(bannerFor({ status: 'COMPILE_ERROR', passedAll: false, passed: 0, failed: 3 }).text)
      .toBe('Compilation error');
  });

  it('shows all cases passed', () => {
    expect(bannerFor({ status: 'COMPLETED', passedAll: true, passed: 3, failed: 0 }).tone).toBe('ok');
  });

  it('counts failed cases out of the total', () => {
    expect(bannerFor({ status: 'COMPLETED', passedAll: false, passed: 1, failed: 2 }).text)
      .toBe('2 of 3 cases failed');
    expect(bannerFor({ status: 'COMPLETED', passedAll: false, passed: 2, failed: 1 }).text)
      .toBe('1 of 3 cases failed');
  });
});

describe('test case display', () => {
  it('numbers cases from 1', () => {
    expect(caseLabel(1)).toBe('Test Case 1');
  });

  it('marks hidden cases with a lock, never a pass or fail icon', () => {
    expect(outcomeMark('passed', true)).toEqual({ symbol: 'lock', tone: 'muted' });
    expect(outcomeMark('wrong answer', false)).toEqual({ symbol: 'fail', tone: 'bad' });
    expect(outcomeMark('passed', false)).toEqual({ symbol: 'pass', tone: 'ok' });
  });
});
