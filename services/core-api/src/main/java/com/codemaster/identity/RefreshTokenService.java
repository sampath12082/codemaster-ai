package com.codemaster.identity;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Opaque refresh tokens with rotation. Each refresh revokes the token it used and issues a new one.
 * Presenting a revoked token is treated as theft: every token for that user is revoked.
 */
@Service
public class RefreshTokenService {

    static final Duration LIFETIME = Duration.ofDays(30);

    private static final SecureRandom RANDOM = new SecureRandom();

    /** A new raw token for the client. The raw value is never stored. */
    public record Issued(String token, long expiresInSeconds) {
    }

    private final RefreshTokenStore store;
    private final AppUserRepository users;
    private final Clock clock;

    public RefreshTokenService(RefreshTokenStore store, AppUserRepository users, Clock clock) {
        this.store = store;
        this.users = users;
        this.clock = clock;
    }

    @Transactional
    public Issued issue(AppUser user) {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant now = clock.instant();
        store.insert(user.getId(), hash(raw), now, now.plus(LIFETIME));
        return new Issued(raw, LIFETIME.toSeconds());
    }

    /**
     * Checks and retires a refresh token, returning the user it belongs to. The exception does not roll back,
     * so that revoking every token after a reuse is kept.
     */
    @Transactional(noRollbackFor = InvalidRefreshException.class)
    public AppUser rotate(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidRefreshException();
        }
        Instant now = clock.instant();
        RefreshTokenStore.Stored stored = store.findByHash(hash(raw)).orElseThrow(InvalidRefreshException::new);
        if (stored.revoked()) {
            store.revokeAllFor(stored.userId(), now);
            throw new InvalidRefreshException();
        }
        if (!now.isBefore(stored.expiresAt())) {
            throw new InvalidRefreshException();
        }
        if (!store.markRevoked(stored.id(), now)) {
            throw new InvalidRefreshException();
        }
        return users.findById(stored.userId()).orElseThrow(InvalidRefreshException::new);
    }

    /** Revokes a token if it is valid. Unknown or already-revoked tokens are ignored, so logout is idempotent. */
    @Transactional
    public void revoke(String raw) {
        if (raw == null || raw.isBlank()) {
            return;
        }
        store.findByHash(hash(raw)).ifPresent(stored -> store.markRevoked(stored.id(), clock.instant()));
    }

    static String hash(String raw) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }

    public static class InvalidRefreshException extends RuntimeException {
        public InvalidRefreshException() {
            super("the refresh token is invalid or has expired");
        }
    }
}
