// Quiz options are prose unless they look like code. Code is shown in the monospace font; prose uses the body font.
//
// The rule, in order:
//   1. Several lines (a snippet) are code.
//   2. Any code symbol is code: brackets, braces, semicolons, comparison or assignment signs, arrows, scope
//      operators, logical operators, backslashes, backticks, $, # or @.
//   3. A single token with no spaces is code, for example `int`, `Optional.of` or `String[]`.
//   4. Anything else, words separated by spaces with only prose punctuation (commas, full stops, apostrophes,
//      question marks, hyphens), is prose.

const CODE_SYMBOLS = /[(){}[\];=<>]|->|::|&&|\|\||\\|`|\$|#|@/;

export function looksLikeCode(text: string): boolean {
  const t = text.trim();
  if (t === '') return false;
  if (t.includes('\n')) return true;
  if (CODE_SYMBOLS.test(t)) return true;
  return !/\s/.test(t);
}
