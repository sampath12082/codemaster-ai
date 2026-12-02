import { describe, expect, it } from 'vitest';
import { deletionConfirmed, exportFileName, keysOfLearner, passwordProblem, whenLabel } from './accountModel';

describe('deletionConfirmed', () => {
  it('needs the exact word', () => {
    expect(deletionConfirmed('DELETE')).toBe(true);
    expect(deletionConfirmed('  DELETE ')).toBe(true);
    expect(deletionConfirmed('delete')).toBe(false);
    expect(deletionConfirmed('')).toBe(false);
    expect(deletionConfirmed('DELETE MY ACCOUNT')).toBe(false);
  });
});

describe('passwordProblem', () => {
  it('accepts a good password', () => {
    expect(passwordProblem('a brand new passphrase', 'a brand new passphrase', 'old old old old')).toBeNull();
  });

  it('names what is wrong', () => {
    expect(passwordProblem('short', 'short', 'x')).toMatch(/at least 12/);
    expect(passwordProblem('é'.repeat(37), 'é'.repeat(37), 'x')).toMatch(/at most 72 bytes/);
    expect(passwordProblem('same same same same', 'same same same same', 'same same same same')).toMatch(/different/);
    expect(passwordProblem('a brand new passphrase', 'another passphrase!', 'x')).toMatch(/not the same/);
  });
});

describe('keysOfLearner', () => {
  const keys = [
    'codemaster.saved.ada@example.com',
    'codemaster.review.Ada@Example.com',
    'codemaster.saved.bob@example.com',
    'codemaster.theme',
    'other.saved.ada@example.com',
  ];

  it('picks the keys of one learner only', () => {
    expect(keysOfLearner(keys, 'ada@example.com')).toEqual([
      'codemaster.saved.ada@example.com',
      'codemaster.review.Ada@Example.com',
    ]);
  });

  it('picks nothing when the learner is unknown', () => {
    expect(keysOfLearner(keys, null)).toEqual([]);
    expect(keysOfLearner(keys, '  ')).toEqual([]);
  });
});

describe('labels', () => {
  it('formats a date and keeps text that is not one', () => {
    expect(whenLabel('2026-12-02T10:00:00Z', 'en-GB')).toMatch(/2026/);
    expect(whenLabel('not a date')).toBe('not a date');
  });

  it('names the export file by day', () => {
    expect(exportFileName(new Date('2026-12-02T10:00:00Z'))).toBe('codemaster-my-data-2026-12-02.json');
  });
});
