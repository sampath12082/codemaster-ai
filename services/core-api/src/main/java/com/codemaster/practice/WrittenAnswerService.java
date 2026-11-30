package com.codemaster.practice;

import com.codemaster.catalog.Grading;
import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.catalog.QuestionView;
import com.codemaster.progress.Difficulty;
import com.codemaster.progress.EventType;
import com.codemaster.progress.ProgressEvent;
import com.codemaster.progress.ProgressRecorder;
import java.time.Clock;
import java.util.Optional;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Written answers for manual-review questions. Nothing here runs code. The learner compares their
 * answer with the model answer and records a verdict, which is a self-assessment and not an
 * independent review. Only MET counts as a pass in progress.
 */
@Service
public class WrittenAnswerService {

    static final String MANUAL_REVIEW = "manual-review";
    static final int MAX_ANSWER_CHARS = 10_000;

    /** Returned on submit. The model answer is shown only once the learner has submitted their own. */
    public record SubmittedAnswer(long answerId, String modelAnswer) {
    }

    private final QuestionCatalog catalog;
    private final WrittenAnswerStore store;
    private final ProgressRecorder recorder;
    private final Clock clock;

    public WrittenAnswerService(QuestionCatalog catalog, WrittenAnswerStore store, ProgressRecorder recorder,
                                Clock clock) {
        this.catalog = catalog;
        this.store = store;
        this.recorder = recorder;
        this.clock = clock;
    }

    @Transactional
    public SubmittedAnswer submit(String userId, String questionId, String body) {
        catalog.find(questionId).orElseThrow(() -> new AttemptService.QuestionNotFoundException(questionId));
        Grading grading = catalog.grading(questionId)
                .orElseThrow(() -> new AttemptService.QuestionNotFoundException(questionId));
        if (!MANUAL_REVIEW.equals(grading.grader())) {
            throw new AttemptService.UnsupportedQuestionException(questionId
                    + " is graded by running code, so submit it as code instead");
        }
        if (body == null || body.isBlank()) {
            throw new AttemptService.InvalidSubmissionException("answer is required");
        }
        if (body.length() > MAX_ANSWER_CHARS) {
            throw new AttemptService.InvalidSubmissionException(
                    "answer must be at most " + MAX_ANSWER_CHARS + " characters");
        }
        long id = store.insert(userId, questionId, body, clock.instant());
        return new SubmittedAnswer(id, grading.referenceSolution());
    }

    @Transactional
    public void selfReview(String userId, long answerId, SelfVerdict verdict) {
        WrittenAnswerStore.Stored stored = store.find(answerId)
                .filter(row -> row.userId().equals(userId))
                .orElseThrow(() -> new AnswerNotFoundException(answerId));
        if (stored.verdict() != null) {
            throw new AlreadyReviewedException(answerId);
        }
        if (!store.markReviewed(answerId, verdict, clock.instant())) {
            throw new AlreadyReviewedException(answerId);
        }
        QuestionView view = catalog.find(stored.questionId())
                .orElseThrow(() -> new AttemptService.QuestionNotFoundException(stored.questionId()));
        recorder.record(new ProgressEvent(userId,
                verdict == SelfVerdict.MET ? EventType.SUBMISSION_PASSED : EventType.SUBMISSION_FAILED,
                stored.questionId(), view.skills().get(0), null,
                Difficulty.valueOf(view.difficulty()), null, clock.instant()));
    }

    public static class AnswerNotFoundException extends RuntimeException {
        public AnswerNotFoundException(long id) {
            super("no written answer with id " + id);
        }
    }

    public static class AlreadyReviewedException extends RuntimeException {
        public AlreadyReviewedException(long id) {
            super("written answer " + id + " has already been reviewed");
        }
    }
}
