package com.codemaster.catalog;

import com.codemaster.runner.HttpCheck;
import com.codemaster.runner.TestCase;
import java.util.List;

/**
 * Server-side grading data for one question. Includes hidden tests, so it must never be serialised
 * into a learner response.
 *
 * @param questionId  the question this grades
 * @param technology  for example JAVA, PYTHON
 * @param entryMethod method the driver calls, taken from the signature; null when the signature has none
 * @param tests       sample and hidden tests
 * @param grader      how the answer is graded: a runner grader name, or "manual-review" for written answers
 * @param referenceSolution the model answer, shown to the learner only after a written answer is submitted
 * @param httpChecks  MockMvc checks for spring-mockmvc graders; empty for every other grader
 */
public record Grading(String questionId, String technology, String entryMethod, List<TestCase> tests,
                      String grader, String referenceSolution, List<HttpCheck> httpChecks) {
}
