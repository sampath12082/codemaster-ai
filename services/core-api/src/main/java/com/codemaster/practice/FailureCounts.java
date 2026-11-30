package com.codemaster.practice;

/** How many failed submissions a learner has made on a question. Hints unlock from this count. */
@FunctionalInterface
public interface FailureCounts {

    long failures(String userId, String questionId);
}
