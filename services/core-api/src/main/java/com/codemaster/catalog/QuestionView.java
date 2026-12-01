package com.codemaster.catalog;

import com.codemaster.quiz.QuizView;
import java.util.List;

/**
 * The learner-facing view of a question. It has no tests, no reference solution and no hints.
 * {@code answerMode} is CODE when the learner submits code, WRITTEN for a manual-review written answer,
 * or QUIZ for an auto-graded quiz (then {@code type} is the quiz format and {@code quiz} holds the choices).
 * {@code timeLimitMinutes} is the effective limit: the YAML override, or the default from {@link TimeLimits}.
 * Hidden tests and quiz answer keys must never leave the server, so they are not fields here at all.
 */
public record QuestionView(
        String id,
        String technology,
        List<String> versions,
        String type,
        String difficulty,
        String title,
        List<String> skills,
        List<String> objectives,
        String statement,
        String signature,
        List<String> constraints,
        List<Example> examples,
        List<String> referenceLinks,
        String status,
        String answerMode,
        int timeLimitMinutes,
        QuizView quiz) {

    public record Example(String input, String output, String explanation) {
    }
}
