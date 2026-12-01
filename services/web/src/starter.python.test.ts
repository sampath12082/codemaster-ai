import { describe, expect, it } from 'vitest';
import { starterFor } from './starter';
import { isUnanswered, starterCode } from './interview';
import type { Question } from './types';

const py = { technology: 'PYTHON', signature: 'def count_words(text: str) -> dict[str, int]', constraints: [] } as unknown as Question;
const java = { technology: 'JAVA', signature: 'public int sum(int n)', constraints: [] } as unknown as Question;

describe('starter text by technology', () => {
  it('gives a Python def line with a colon and an indented placeholder body', () => {
    expect(starterFor(py)).toBe(
      '# Returns: dict[str, int]\n# Parameters: text (str)\ndef count_words(text: str) -> dict[str, int]:\n    # your solution here',
    );
  });

  it('keeps the Java method body with braces', () => {
    expect(starterFor(java)).toBe(
      '/**\n * Returns: int\n * Parameters: n (int)\n */\npublic int sum(int n) {\n    // your solution here\n}',
    );
  });

  it('counts the untouched Python starter as unanswered and real Python code as answered', () => {
    expect(isUnanswered(py, starterCode(py))).toBe(true);
    expect(isUnanswered(py, 'def count_words(text: str) -> dict[str, int]:\n    return {}')).toBe(false);
  });
});
