package com.codemaster.practice;

import java.time.Instant;
import java.util.Optional;

/** Persistence for written answers. The service talks to this interface so it can be tested without a database. */
public interface WrittenAnswerStore {

    /** A stored answer. {@code verdict} is null until the learner has self-reviewed it. */
    record Stored(long id, String userId, String questionId, SelfVerdict verdict) {
    }

    long insert(String userId, String questionId, String body, Instant submittedAt);

    Optional<Stored> find(long id);

    /** Sets the verdict only if none is set yet. Returns false when the answer was already reviewed. */
    boolean markReviewed(long id, SelfVerdict verdict, Instant reviewedAt);
}
