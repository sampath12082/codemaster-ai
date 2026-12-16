package com.codemaster.quiz;

import java.util.regex.Pattern;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Pattern;

/**
 * Reads and checks the {@code quiz:} block of a YAML item. A malformed item stops the catalog at startup,
 * naming the question, so a bad answer key is never served. Mirrors the checks in scripts/validate-content.py.
 */
public final class QuizParser {

    public static final int MIN_OPTIONS = 3;
    public static final int MAX_OPTIONS = 6;
    public static final int MAX_BLANK_ANSWER_CHARS = 60;
    private static final Pattern BLANK_MARKER = Pattern.compile("_{4,}");

    private QuizParser() {
    }

    /**
     * The server-side key for a quiz item, or null when the item is not a quiz item.
     *
     * @throws IllegalStateException naming the question when the quiz block is malformed
     */
    @SuppressWarnings("unchecked")
    public static QuizKey parse(Map<String, Object> raw) {
        String id = text(raw.get("id"));
        if (!"quiz".equals(text(raw.get("grader")))) {
            if (raw.containsKey("quiz") || QuizType.isQuizType(text(raw.get("type")))) {
                throw fail(id, "quiz types and the quiz block need grader: quiz");
            }
            return null;
        }
        String typeName = text(raw.get("type"));
        if (!QuizType.isQuizType(typeName)) {
            throw fail(id, "type must be MCQ, MULTI_SELECT, TRUE_FALSE, FILL_BLANK or OUTPUT_PREDICTION, got " + typeName);
        }
        QuizType type = QuizType.valueOf(typeName);
        if (!(raw.get("quiz") instanceof Map<?, ?>)) {
            throw fail(id, "a quiz item needs a quiz block");
        }
        Map<String, Object> quiz = (Map<String, Object>) raw.get("quiz");
        for (String key : quiz.keySet()) {
            if (!allowedKeys(type).contains(key)) {
                throw fail(id, "unknown key " + key + " in the quiz block for " + type);
            }
        }
        if (!(quiz.get("explanation") instanceof String explanation) || explanation.isBlank()) {
            throw fail(id, "explanation is required");
        }
        if (quiz.containsKey("snippet") && !(quiz.get("snippet") instanceof String snippet && !snippet.isBlank())) {
            throw fail(id, "snippet must be non-blank text");
        }
        if (type == QuizType.OUTPUT_PREDICTION && !quiz.containsKey("snippet")) {
            throw fail(id, "OUTPUT_PREDICTION needs a snippet to predict");
        }

        return switch (type) {
            case MCQ, OUTPUT_PREDICTION -> {
                List<String> options = options(id, quiz.get("options"));
                if (!(quiz.get("answer") instanceof Integer answer) || answer < 0 || answer >= options.size()) {
                    throw fail(id, "answer must be an option index from 0 to " + (options.size() - 1));
                }
                yield new QuizKey(id, type, options, new TreeSet<>(Set.of(answer)), null, List.of(), explanation);
            }
            case MULTI_SELECT -> {
                List<String> options = options(id, quiz.get("options"));
                if (!(quiz.get("answer") instanceof List<?> list)) {
                    throw fail(id, "answer must be a list of option indexes");
                }
                TreeSet<Integer> correct = new TreeSet<>();
                for (Object o : list) {
                    if (!(o instanceof Integer i) || i < 0 || i >= options.size()) {
                        throw fail(id, "every answer must be an option index from 0 to " + (options.size() - 1));
                    }
                    if (!correct.add(i)) {
                        throw fail(id, "answer lists option " + i + " twice");
                    }
                }
                if (correct.size() < 2 || correct.size() >= options.size()) {
                    throw fail(id, "multi-select needs at least 2 correct options and at least 1 wrong one");
                }
                yield new QuizKey(id, type, options, correct, null, List.of(), explanation);
            }
            case TRUE_FALSE -> {
                if (!(quiz.get("answer") instanceof Boolean answer)) {
                    throw fail(id, "answer must be true or false");
                }
                yield new QuizKey(id, type, null, new TreeSet<>(), answer, List.of(), explanation);
            }
            case FILL_BLANK -> {
                String statement = text(raw.get("statement"));
                if (statement == null || BLANK_MARKER.matcher(statement).results().count() != 1) {
                    throw fail(id, "the statement must contain exactly one blank, written as ____");
                }
                List<String> accepted = acceptedAnswers(id, quiz.get("accepted_answers"), statement);
                yield new QuizKey(id, type, null, new TreeSet<>(), null, accepted, explanation);
            }
        };
    }

    private static final String ORDINAL = "(first|second|third|fourth|fifth|sixth|last)";

    // An explanation such as "the first and third choices are right" or "Option 0 is wrong" is only true while the
    // options stay in file order. Matching too much is harmless (that question is not shuffled), so this errs wide.
    private static final Pattern EXPLANATION_BY_POSITION = Pattern.compile(
            "\\b" + ORDINAL + " (two |three )?(option|choice|answer)s?\\b"
                    + "|\\b(option|choice)s? ([A-F0-9]|one|two|three|four|five)\\b"
                    + "|\\b" + ORDINAL + "\\b.{0,40}\\b(wrong|right|correct|incorrect)\\b"
                    + "|\\b(wrong|right|correct)\\b.{0,25}\\bthe " + ORDINAL + "\\b"
                    + "|\\bthe " + ORDINAL + " (and (the )?" + ORDINAL + " )?(is|are|one)\\b"
                    + "|\\([A-F]\\)|\\b[A-F] is (wrong|right|correct)\\b|\\bindex [0-5]\\b",
            Pattern.CASE_INSENSITIVE);

    private static final Pattern OPTION_BY_POSITION = Pattern.compile(
            "\\b(all|none|both|neither|any) of (the )?(above|below|these)\\b|\\bthe (above|former|latter)\\b",
            Pattern.CASE_INSENSITIVE);

    static boolean dependsOnPosition(List<String> options, Object explanation) {
        return explanation instanceof String text && EXPLANATION_BY_POSITION.matcher(text).find()
                || options.stream().anyMatch(option -> OPTION_BY_POSITION.matcher(option).find());
    }

    /** The learner-facing view, or null for a non-quiz item. Call only after {@link #parse} accepted the item. */
    @SuppressWarnings("unchecked")
    public static QuizView view(Map<String, Object> raw) {
        if (!"quiz".equals(text(raw.get("grader")))) {
            return null;
        }
        Map<String, Object> quiz = (Map<String, Object>) raw.get("quiz");
        List<String> options = null;
        if (quiz.get("options") instanceof List<?> list) {
            options = list.stream().map(String::valueOf).toList();
        }
        return new QuizView(options, quiz.get("snippet") instanceof String s ? s : null,
                options != null && dependsOnPosition(options, quiz.get("explanation")));
    }

    private static Set<String> allowedKeys(QuizType type) {
        return switch (type) {
            case MCQ, MULTI_SELECT, OUTPUT_PREDICTION -> Set.of("options", "answer", "explanation", "snippet");
            case TRUE_FALSE -> Set.of("answer", "explanation", "snippet");
            case FILL_BLANK -> Set.of("accepted_answers", "explanation", "snippet");
        };
    }

    private static List<String> options(String id, Object raw) {
        if (!(raw instanceof List<?> list) || list.size() < MIN_OPTIONS || list.size() > MAX_OPTIONS) {
            throw fail(id, "options must be a list of " + MIN_OPTIONS + " to " + MAX_OPTIONS + " entries");
        }
        List<String> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Object o : list) {
            if (!(o instanceof String s) || s.isBlank()) {
                throw fail(id, "every option must be non-blank text");
            }
            if (!seen.add(QuizGrader.normalize(s))) {
                throw fail(id, "duplicate option " + s);
            }
            out.add(s);
        }
        return List.copyOf(out);
    }

    private static List<String> acceptedAnswers(String id, Object raw, String statement) {
        if (!(raw instanceof List<?> list) || list.isEmpty()) {
            throw fail(id, "accepted_answers must be a non-empty list");
        }
        String normalizedStatement = QuizGrader.normalize(statement);
        List<String> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Object o : list) {
            if (!(o instanceof String s) || s.isBlank()) {
                throw fail(id, "every accepted answer must be non-blank text");
            }
            String normalized = QuizGrader.normalize(s);
            if (normalized.length() > MAX_BLANK_ANSWER_CHARS) {
                throw fail(id, "an accepted answer is longer than " + MAX_BLANK_ANSWER_CHARS + " characters");
            }
            if (!seen.add(normalized)) {
                throw fail(id, "duplicate accepted answer " + s);
            }
            if (Pattern.compile("(?<!\\w)" + Pattern.quote(normalized) + "(?!\\w)")
                    .matcher(normalizedStatement).find()) {
                throw fail(id, "accepted answer " + s + " appears in the statement");
            }
            out.add(s);
        }
        return List.copyOf(out);
    }

    private static String text(Object o) {
        return o == null ? null : o.toString();
    }

    private static IllegalStateException fail(String id, String message) {
        return new IllegalStateException("question " + id + ": " + message);
    }
}
