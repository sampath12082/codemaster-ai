import type { Question } from './types';
import { describeParams, parseJavaSignature, parsePythonSignature, type FunctionShape } from './signature';

// The comment above a stub lists the return type and parameters, read from the signature. When the
// signature cannot be read, the stub is given alone.
function javaDoc(shape: FunctionShape | null): string {
  if (!shape) return '';
  return [
    '/**',
    ` * Returns: ${shape.returnType ?? 'not stated'}`,
    ` * Parameters: ${describeParams(shape.params)}`,
    ' */',
  ].join('\n') + '\n';
}

function pythonDoc(shape: FunctionShape | null): string {
  if (!shape) return '';
  return [
    `# Returns: ${shape.returnType ?? 'not stated'}`,
    `# Parameters: ${describeParams(shape.params)}`,
  ].join('\n') + '\n';
}

/** Starter text for a Java item: a doc comment from its signature, then the signature with an empty body. */
export function signatureStarter(signature: string): string {
  return javaDoc(parseJavaSignature(signature)) + signature + ' {\n    // your solution here\n}';
}

/** Starter text for a Python item: a comment from its def line, then the def line with an indented body. */
export function pythonStarter(signature: string): string {
  return pythonDoc(parsePythonSignature(signature)) + signature + ':\n    # your solution here';
}

/**
 * Starter text for the editor. Items with a signature get a method body to fill in. Spring items have no
 * signature: they are submitted as a full Java file, so they start from a file with the package line.
 */
export function starterFor(question: Pick<Question, 'signature' | 'constraints'> & { technology?: string }): string {
  if (question.technology === 'SQL_SERVER') return SQL_STARTER;
  if (!question.signature) return springStarter(question.constraints);
  return question.technology === 'PYTHON' ? pythonStarter(question.signature) : signatureStarter(question.signature);
}

/** Starter text for a SQL item: the answer is one T-SQL query against the tables in the statement. */
export const SQL_STARTER = '-- Write your T-SQL query here.\n';

/** The package the constraints name, such as com.codemaster.catalog, or com.codemaster when none is named. */
export function springPackage(constraints: string[]): string {
  for (const line of constraints) {
    const match = /com\.codemaster(?:\.[a-z][a-z0-9]*)*/.exec(line);
    if (match) return match[0];
  }
  return 'com.codemaster';
}

/** Full-file starter for a Spring item: the package line the constraints name, then a comment. */
export function springStarter(constraints: string[]): string {
  return (
    `package ${springPackage(constraints)};\n\n` +
    '// Write the whole Java file here, with every class you need.\n' +
    '// Keep the package line: Spring Boot scans com.codemaster.\n'
  );
}
