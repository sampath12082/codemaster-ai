package com.codemaster.assessment;

/** Whether a learner has a recorded submission for a question (a graded run, a quiz answer or a reviewed written answer). */
@FunctionalInterface
public interface SubmissionLedger {

    boolean hasSubmitted(String userId, String questionId);
}
