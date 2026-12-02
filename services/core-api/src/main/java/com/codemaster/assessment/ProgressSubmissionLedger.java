package com.codemaster.assessment;

import com.codemaster.progress.EventType;
import com.codemaster.progress.ProgressEventRepository;
import org.springframework.stereotype.Component;

/** Reads the submission events that the progress recorder stores. Opening or starting a question does not count. */
@Component
public class ProgressSubmissionLedger implements SubmissionLedger, PassedSubmissionLedger {

    private final ProgressEventRepository events;

    public ProgressSubmissionLedger(ProgressEventRepository events) {
        this.events = events;
    }

    /** Any graded submission, passed or failed. */
    @Override
    public boolean hasSubmitted(String userId, String questionId) {
        return hasPassed(userId, questionId)
                || events.countByUserIdAndQuestionIdAndEventType(userId, questionId, EventType.SUBMISSION_FAILED) > 0;
    }

    /** A graded submission in which every test passed. */
    @Override
    public boolean hasPassed(String userId, String questionId) {
        return events.countByUserIdAndQuestionIdAndEventType(userId, questionId, EventType.SUBMISSION_PASSED) > 0;
    }
}
