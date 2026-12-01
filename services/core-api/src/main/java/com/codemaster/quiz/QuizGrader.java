package com.codemaster.quiz;

import com.codemaster.practice.AttemptService;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;

/**
 * Grades a quiz answer. Every match is exact and all-or-nothing: no partial credit.
 *
 * <ul>
 *   <li>MCQ, OUTPUT_PREDICTION: the answer is one integer index. Correct when it equals the correct index.</li>
 *   <li>MULTI_SELECT: the answer is an array of distinct indexes, at least one. Correct only when the set of
 *       indexes equals the set of correct indexes. A wrong option chosen, or a right one missing, is wrong.</li>
 *   <li>TRUE_FALSE: the answer is a JSON boolean.</li>
 *   <li>FILL_BLANK: the answer is a string. It is normalised by trimming, collapsing each run of whitespace to
 *       one space, and lower-casing with Locale.ROOT. Correct when the normalised text equals one of the
 *       normalised accepted answers. Nothing else changes: punctuation and spelling count.</li>
 * </ul>
 *
 * Malformed answers (wrong JSON type, index out of range, index repeated, blank text, text over
 * {@value #MAX_BLANK_CHARS} characters) throw InvalidSubmission and nothing is recorded.
 */
public final class QuizGrader {

    public static final int MAX_BLANK_CHARS = 200;

    private QuizGrader() {
    }

    /** True when the answer is correct. Throws InvalidSubmission when the answer is malformed. */
    public static boolean grade(QuizKey key, JsonNode answer) {
        if (answer == null || answer.isNull() || answer.isMissingNode()) {
            throw malformed("answer is required");
        }
        return switch (key.type()) {
            case MCQ, OUTPUT_PREDICTION -> key.correctIndexes().equals(Set.of(index(answer, key.options().size())));
            case MULTI_SELECT -> key.correctIndexes().equals(selection(answer, key.options().size()));
            case TRUE_FALSE -> {
                if (!answer.isBoolean()) {
                    throw malformed("answer must be true or false");
                }
                yield answer.booleanValue() == key.trueFalseAnswer();
            }
            case FILL_BLANK -> {
                if (!answer.isTextual() || answer.asText().length() > MAX_BLANK_CHARS) {
                    throw malformed("answer must be text of at most " + MAX_BLANK_CHARS + " characters");
                }
                String given = normalize(answer.asText());
                if (given.isEmpty()) {
                    throw malformed("answer must not be blank");
                }
                yield key.acceptedAnswers().stream().map(QuizGrader::normalize).anyMatch(given::equals);
            }
        };
    }

    /** Trim, collapse whitespace runs to one space, lower-case with Locale.ROOT. */
    public static String normalize(String text) {
        return text.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private static int index(JsonNode node, int optionCount) {
        if (node == null || !node.isIntegralNumber() || !node.canConvertToInt()) {
            throw malformed("answer must be an option index");
        }
        int value = node.intValue();
        if (value < 0 || value >= optionCount) {
            throw malformed("option index " + value + " is out of range");
        }
        return value;
    }

    private static Set<Integer> selection(JsonNode node, int optionCount) {
        if (!node.isArray() || node.isEmpty()) {
            throw malformed("select at least one option");
        }
        TreeSet<Integer> chosen = new TreeSet<>();
        for (JsonNode element : node) {
            if (!chosen.add(index(element, optionCount))) {
                throw malformed("an option was chosen twice");
            }
        }
        return chosen;
    }

    private static AttemptService.InvalidSubmissionException malformed(String message) {
        return new AttemptService.InvalidSubmissionException(message);
    }
}
