package com.codemaster.quiz;

import java.util.List;

/**
 * The learner-facing part of a quiz question: what to choose from and any code to read.
 * It has no answer, no accepted answers and no explanation. Those are sent only in the submission result.
 *
 * @param options the choices in order (null for TRUE_FALSE and FILL_BLANK)
 * @param snippet code shown with the question, or null
 */
public record QuizView(List<String> options, String snippet, boolean fixedOrder) {
}
