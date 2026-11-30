package com.codemaster.practice;

import com.codemaster.progress.EventType;
import com.codemaster.progress.ProgressEventRepository;
import org.springframework.stereotype.Component;

@Component
class ProgressFailureCounts implements FailureCounts {

    private final ProgressEventRepository events;

    ProgressFailureCounts(ProgressEventRepository events) {
        this.events = events;
    }

    @Override
    public long failures(String userId, String questionId) {
        return events.countByUserIdAndQuestionIdAndEventType(userId, questionId, EventType.SUBMISSION_FAILED);
    }
}
