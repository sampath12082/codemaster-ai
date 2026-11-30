package com.codemaster.identity;

import java.time.Instant;
import java.util.Optional;

/** Persistence for refresh tokens. Only hashes are stored. */
public interface RefreshTokenStore {

    /** A stored token. {@code revoked} is true once it has been used or revoked. */
    record Stored(long id, long userId, Instant expiresAt, boolean revoked) {
    }

    void insert(long userId, String tokenHash, Instant createdAt, Instant expiresAt);

    Optional<Stored> findByHash(String tokenHash);

    /** Revokes only if the token is not already revoked. Returns false when it was. */
    boolean markRevoked(long id, Instant revokedAt);

    /** Revokes every live token for a user, used when a revoked token is presented again. */
    int revokeAllFor(long userId, Instant revokedAt);
}
