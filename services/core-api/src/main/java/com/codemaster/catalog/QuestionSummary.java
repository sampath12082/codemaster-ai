package com.codemaster.catalog;

import java.util.Arrays;
import java.util.List;

/**
 * The light view of a question for the library list, the sidebar, the interview pool and progress. It carries
 * only what a card, a filter or a sort reads: no statement, examples, objectives, versions, quiz options or links.
 * The full {@link QuestionView} is loaded by id when a learner opens a question. Answer keys, hidden tests and
 * reference solutions are never part of either view.
 *
 * <p>On the wire the list is column-oriented: {@code {"fields": [...], "rows": [[...], ...]}}. The field names
 * are written once rather than once per question, which keeps 352 questions well under 60 KB.
 */
public record QuestionSummary(
        String id,
        String technology,
        String type,
        String difficulty,
        String title,
        List<String> skills,
        String answerMode,
        int timeLimitMinutes) {

    /** Column names, in the order of {@link #row()}. */
    public static final List<String> FIELDS = List.of(
            "id", "technology", "type", "difficulty", "title", "skills", "answerMode", "timeLimitMinutes");

    public static QuestionSummary of(QuestionView view) {
        return new QuestionSummary(
                view.id(),
                view.technology(),
                view.type(),
                view.difficulty(),
                view.title(),
                view.skills(),
                view.answerMode(),
                view.timeLimitMinutes());
    }

    /** The values in {@link #FIELDS} order. Nulls are allowed (a missing type, for example). */
    public List<Object> row() {
        return Arrays.asList(id, technology, type, difficulty, title, skills, answerMode, timeLimitMinutes);
    }
}
