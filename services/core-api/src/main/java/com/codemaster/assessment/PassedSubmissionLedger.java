package com.codemaster.assessment;

/**
 * Whether a learner has passed a question: a graded submission in which every test passed. A failed or skipped
 * question does not count. Used to decide whether a reference solution may be shown.
 */
@FunctionalInterface
public interface PassedSubmissionLedger {

    boolean hasPassed(String userId, String questionId);
}
