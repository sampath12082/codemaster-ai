package com.codemaster.identity;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Forgotten passwords. A link works once and for one hour; asking again retires the earlier link. Asking never says
 * whether the address has an account. Choosing a new password signs the user out everywhere.
 */
@Service
public class PasswordResetService {

    static final Duration LIFETIME = Duration.ofHours(1);
    /** Links one account can be sent per hour, so the form cannot be used to flood an inbox. */
    static final int MAX_REQUESTS_PER_HOUR = 3;

    private static final SecureRandom RANDOM = new SecureRandom();

    private final PasswordResetStore store;
    private final AppUserRepository users;
    private final RefreshTokenStore refreshTokens;
    private final PasswordEncoder passwords;
    private final ResetMailer mailer;
    private final Clock clock;
    private final String publicUrl;

    public PasswordResetService(PasswordResetStore store, AppUserRepository users, RefreshTokenStore refreshTokens,
            PasswordEncoder passwords, ResetMailer mailer, Clock clock,
            @Value("${codemaster.public-url:https://codemaster.chaitrasmicrogreens.com}") String publicUrl) {
        this.store = store;
        this.users = users;
        this.refreshTokens = refreshTokens;
        this.passwords = passwords;
        this.mailer = mailer;
        this.clock = clock;
        this.publicUrl = publicUrl.endsWith("/") ? publicUrl.substring(0, publicUrl.length() - 1) : publicUrl;
    }

    /** Sends a reset link if the address has an account. Returns nothing either way. */
    @Transactional
    public void request(String email) {
        String normalised;
        try {
            normalised = AccountService.normaliseEmail(email);
        } catch (AccountService.InvalidRegistrationException e) {
            return;
        }
        users.findByEmail(normalised).ifPresent(user -> {
            Instant now = clock.instant();
            if (store.countCreatedSince(user.getId(), now.minus(Duration.ofHours(1))) >= MAX_REQUESTS_PER_HOUR) {
                return;
            }
            store.invalidateUnused(user.getId(), now);
            byte[] bytes = new byte[32];
            RANDOM.nextBytes(bytes);
            String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
            store.insert(user.getId(), RefreshTokenService.hash(raw), now, now.plus(LIFETIME));
            mailer.sendResetLink(user.getEmail(), publicUrl + "/#/reset-password?token=" + raw);
        });
    }

    /**
     * Sets a new password from a link. The password is checked before the link is used up, so a too-short password
     * can be corrected without asking for another link.
     */
    @Transactional(noRollbackFor = InvalidResetTokenException.class)
    public void reset(String raw, String newPassword) {
        AccountService.validatePassword(newPassword);
        if (raw == null || raw.isBlank()) {
            throw new InvalidResetTokenException();
        }
        Instant now = clock.instant();
        PasswordResetStore.Stored stored = store.findByHash(RefreshTokenService.hash(raw))
                .orElseThrow(InvalidResetTokenException::new);
        if (stored.used() || !now.isBefore(stored.expiresAt()) || !store.markUsed(stored.id(), now)) {
            throw new InvalidResetTokenException();
        }
        AppUser user = users.findById(stored.userId()).orElseThrow(InvalidResetTokenException::new);
        user.changePasswordHash(passwords.encode(newPassword));
        users.save(user);
        refreshTokens.revokeAllFor(user.getId(), now);
    }

    public static class InvalidResetTokenException extends RuntimeException {
        public InvalidResetTokenException() {
            super("this reset link is invalid, has expired or was already used");
        }
    }
}
