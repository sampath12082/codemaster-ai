package com.codemaster.assessment;

import com.codemaster.catalog.QuestionCatalog;
import org.springframework.stereotype.Service;

/**
 * Returns the reviewer notes for one question to one learner. The rule is enforced here, not in the page:
 * notes are returned only after the learner has submitted that question. Before a submission the answer is
 * refused, so the notes are never sent for a question the learner has not attempted.
 */
@Service
public class AssessmentService {

    private final QuestionCatalog catalog;
    private final SubmissionLedger ledger;

    public AssessmentService(QuestionCatalog catalog, SubmissionLedger ledger) {
        this.catalog = catalog;
        this.ledger = ledger;
    }

    public AssessmentNotes notesFor(String userId, String questionId) {
        if (catalog.find(questionId).isEmpty()) {
            throw new UnknownQuestionException(questionId);
        }
        if (!ledger.hasSubmitted(userId, questionId)) {
            throw new NotSubmittedException(questionId);
        }
        return catalog.assessment(questionId).orElseThrow(() -> new NoNotesException(questionId));
    }

    public static class UnknownQuestionException extends RuntimeException {
        public UnknownQuestionException(String id) {
            super("no question with id " + id);
        }
    }

    /** Refused until the learner has submitted the question. Does not say whether notes exist. */
    public static class NotSubmittedException extends RuntimeException {
        public NotSubmittedException(String id) {
            super("Submit an answer to this question to see its notes.");
        }
    }

    public static class NoNotesException extends RuntimeException {
        public NoNotesException(String id) {
            super("This question has no notes yet.");
        }
    }
}
