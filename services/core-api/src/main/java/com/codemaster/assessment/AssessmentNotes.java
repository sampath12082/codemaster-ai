package com.codemaster.assessment;

import java.util.List;

/**
 * Reviewer notes for a question, shown in the after-assessment report. They describe what the question
 * probes, the concepts it assesses, its complexity, general edge cases and follow-up questions.
 * They never contain a reference solution, hidden test data or a quiz answer: the content validator
 * checks that, and {@link AssessmentService} serves them only after the learner has submitted the question.
 */
public record AssessmentNotes(
        String probes,
        List<String> concepts,
        String timeComplexity,
        String spaceComplexity,
        List<String> edgeCases,
        List<String> followUps) {
}
