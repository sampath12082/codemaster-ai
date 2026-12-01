package com.codemaster.identity;

import java.time.Instant;
import java.util.Optional;

/** Persistence for password reset tokens. Only hashes are stored. */
public interface PasswordResetStore {

    /** A stored token. {@code used} is true once it has been used or replaced by a newer one. */
    record Stored(long id, long userId, Instant expiresAt, boolean used) {
    }

    void insert(long userId, String tokenHash, Instant createdAt, Instant expiresAt);

    Optional<Stored> findByHash(String tokenHash);

    /** Marks the token used only if it was not used already. Returns false when it was. */
    boolean markUsed(long id, Instant usedAt);

    /** Retires every unused token of a user, so only the newest link works. */
    int invalidateUnused(long userId, Instant at);

    /** How many tokens were created for the user at or after the given time. */
    int countCreatedSince(long userId, Instant since);
}
