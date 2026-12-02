import { describe, expect, it } from 'vitest';
import {
  offersReferenceSolution,
  referenceEditorLanguage,
  referenceErrorMessage,
  referenceLanguageName,
} from './referenceSolution';

describe('offersReferenceSolution', () => {
  it('offers the solution for a coding question after a pass', () => {
    expect(offersReferenceSolution({ answerMode: 'CODE' }, true)).toBe(true);
  });

  it('does not offer it before a pass', () => {
    expect(offersReferenceSolution({ answerMode: 'CODE' }, false)).toBe(false);
  });

  it('never offers it for quiz or written questions, even after a pass', () => {
    expect(offersReferenceSolution({ answerMode: 'QUIZ' }, true)).toBe(false);
    expect(offersReferenceSolution({ answerMode: 'WRITTEN' }, true)).toBe(false);
  });
});

describe('language names and editor language', () => {
  it('names the languages for the reader', () => {
    expect(referenceLanguageName('java')).toBe('Java');
    expect(referenceLanguageName('python')).toBe('Python');
    expect(referenceLanguageName('kotlin')).toBe('kotlin');
  });

  it('uses the Python editor only for Python, and Java otherwise', () => {
    expect(referenceEditorLanguage('python')).toBe('python');
    expect(referenceEditorLanguage('java')).toBe('java');
    expect(referenceEditorLanguage('other')).toBe('java');
  });
});

describe('referenceErrorMessage', () => {
  it('explains a lock and a missing solution in plain words', () => {
    expect(referenceErrorMessage({ code: 'SOLUTION_LOCKED' })).toBe('Pass this question to see one possible answer.');
    expect(referenceErrorMessage({ code: 'NO_REFERENCE_SOLUTION' })).toBe('This question has no reference solution.');
  });

  it('asks to retry for anything else', () => {
    expect(referenceErrorMessage({ code: null })).toMatch(/Open it again to retry/);
    expect(referenceErrorMessage(null)).toMatch(/Open it again to retry/);
  });
});
