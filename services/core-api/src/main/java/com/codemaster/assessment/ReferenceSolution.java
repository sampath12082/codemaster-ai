package com.codemaster.assessment;

/**
 * One possible answer to a coding question, shown after the learner has passed it. {@code language} is
 * "java" or "python", the same names the editor uses. Carries no hidden test data.
 */
public record ReferenceSolution(String language, String code) {
}
