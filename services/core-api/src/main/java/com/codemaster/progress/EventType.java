package com.codemaster.progress;

/** Learning actions recorded as ProgressEvents (design section 9A.2). */
public enum EventType {
    ATTEMPT_STARTED,
    SUBMISSION_FAILED,
    SUBMISSION_PASSED,
    LESSON_COMPLETED,
    TIME_TICK
}
