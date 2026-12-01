package com.codemaster.quiz;

import java.util.List;

/**
 * The result of one quiz submission. The count fields mirror the code result (one question, so passed is
 * 1 or 0), which lets the interview score quiz and code questions the same way. The explanation and the
 * correct answers are included because the learner has submitted; the interview shows them only in its summary.
 */
public record QuizSubmissionResult(
        String status,
        boolean passedAll,
        int passed,
        int failed,
        List<String> compileMessages,
        boolean correct,
        List<String> correctAnswers,
        String explanation) {
}
