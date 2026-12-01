import { describe, expect, it } from 'vitest';
import { resetTokenFromHash } from './pages/ResetPassword';

describe('resetTokenFromHash', () => {
  it('reads the token from a reset link', () => {
    expect(resetTokenFromHash('#/reset-password?token=abc_DEF-123')).toBe('abc_DEF-123');
  });

  it('returns an empty string when there is no token', () => {
    expect(resetTokenFromHash('#/reset-password')).toBe('');
    expect(resetTokenFromHash('#/reset-password?other=1')).toBe('');
  });
});
