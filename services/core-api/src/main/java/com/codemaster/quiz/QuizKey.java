package com.codemaster.quiz;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * Server-only answer key for one quiz question. Never serialised to a learner: the learner view is
 * {@link QuizView}, which has no answer and no explanation.
 *
 * @param questionId      the question this grades
 * @param type            the quiz format
 * @param options         option texts, in order (null for TRUE_FALSE and FILL_BLANK)
 * @param correctIndexes  correct option indexes, sorted (MCQ, MULTI_SELECT, OUTPUT_PREDICTION; empty otherwise)
 * @param trueFalseAnswer the correct boolean (TRUE_FALSE only; null otherwise)
 * @param acceptedAnswers accepted blank answers in the author's wording (FILL_BLANK only; empty otherwise)
 * @param explanation     shown to the learner only after a submission
 */
public record QuizKey(String questionId, QuizType type, List<String> options, Set<Integer> correctIndexes,
                      Boolean trueFalseAnswer, List<String> acceptedAnswers, String explanation) {

    /** The correct answer as text, for the result after a submission. */
    public List<String> correctAnswers() {
        List<String> out = new ArrayList<>();
        switch (type) {
            case MCQ, OUTPUT_PREDICTION, MULTI_SELECT -> correctIndexes.forEach(i -> out.add(options.get(i)));
            case TRUE_FALSE -> out.add(trueFalseAnswer ? "True" : "False");
            case FILL_BLANK -> out.add(acceptedAnswers.get(0));
        }
        return List.copyOf(out);
    }
}
