import { describe, expect, it } from 'vitest';
import { maskEmail } from './mask';

describe('maskEmail', () => {
  it('keeps the first and last character of the name and the whole domain', () => {
    expect(maskEmail('sampath12082@gmail.com')).toBe('s***2@gmail.com');
    expect(maskEmail('asha.verma@example.org')).toBe('a***a@example.org');
  });

  it('hides short names completely apart from the first character', () => {
    expect(maskEmail('ab@x.io')).toBe('a***@x.io');
    expect(maskEmail('a@x.io')).toBe('a***@x.io');
  });

  it('copes with text that has no @', () => {
    expect(maskEmail('not-an-email')).toBe('n***');
    expect(maskEmail('')).toBe('***');
  });

  it('never returns the original address', () => {
    for (const email of ['sampath12082@gmail.com', 'ab@x.io', 'not-an-email']) {
      expect(maskEmail(email)).not.toBe(email);
      expect(maskEmail(email)).toContain('***');
    }
  });
});
