package com.codemaster.assessment;

import com.codemaster.progress.EventType;
import com.codemaster.progress.ProgressEventRepository;
import org.springframework.stereotype.Component;

/** Reads the submission events that the progress recorder stores. Opening or starting a question does not count. */
@Component
public class ProgressSubmissionLedger implements SubmissionLedger {

    private final ProgressEventRepository events;

    public ProgressSubmissionLedger(ProgressEventRepository events) {
        this.events = events;
    }

    @Override
    public boolean hasSubmitted(String userId, String questionId) {
        return events.countByUserIdAndQuestionIdAndEventType(userId, questionId, EventType.SUBMISSION_PASSED) > 0
                || events.countByUserIdAndQuestionIdAndEventType(userId, questionId, EventType.SUBMISSION_FAILED) > 0;
    }
}
