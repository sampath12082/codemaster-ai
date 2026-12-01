package com.codemaster.quiz;

import java.util.Arrays;

/** The five auto-graded question formats. Each one has its own answer shape (see QuizGrader). */
public enum QuizType {
    /** One correct option. Answer: an index. */
    MCQ,
    /** Two or more correct options, all or nothing. Answer: an array of indexes. */
    MULTI_SELECT,
    /** Answer: a boolean. */
    TRUE_FALSE,
    /** One blank, matched against a list of accepted answers. Answer: a string. */
    FILL_BLANK,
    /** Choose the printed output of a snippet. Answer: an index. */
    OUTPUT_PREDICTION;

    public static boolean isQuizType(String value) {
        return value != null && Arrays.stream(values()).anyMatch(t -> t.name().equals(value));
    }
}
