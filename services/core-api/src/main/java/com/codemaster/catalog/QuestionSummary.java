package com.codemaster.catalog;

import java.util.List;

/**
 * The light view of a question for the library list, the sidebar, the interview pool and progress. It carries
 * only what a card, a filter or a sort needs: no statement, examples, objectives, quiz options or links.
 * The full {@link QuestionView} is loaded by id when a learner opens a question. Answer keys, hidden tests and
 * reference solutions are never part of either view.
 */
public record QuestionSummary(
        String id,
        String technology,
        List<String> versions,
        String type,
        String difficulty,
        String title,
        List<String> skills,
        String status,
        String answerMode,
        int timeLimitMinutes) {

    public static QuestionSummary of(QuestionView view) {
        return new QuestionSummary(
                view.id(),
                view.technology(),
                view.versions(),
                view.type(),
                view.difficulty(),
                view.title(),
                view.skills(),
                view.status(),
                view.answerMode(),
                view.timeLimitMinutes());
    }
}
