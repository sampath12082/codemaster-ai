package com.codemaster.identity;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * What a signed-in learner can do to their own account. Sensitive actions need the current password and are
 * rate-limited. Nothing here returns a password hash or a token.
 */
@Service
public class AccountSettingsService {

    public record Profile(String email, String displayName, Instant createdAt, int activeSessions) {
    }

    public record Export(Instant exportedAt, Profile account, List<JdbcAccountDataStore.SignIn> signIns,
            List<JdbcAccountDataStore.ProgressRow> progressEvents,
            List<JdbcAccountDataStore.WrittenAnswerRow> writtenAnswers) {
    }

    private final AppUserRepository users;
    private final JdbcAccountDataStore data;
    private final PasswordEncoder passwords;
    private final SensitiveActionLimiter limiter;
    private final Clock clock;

    public AccountSettingsService(AppUserRepository users, JdbcAccountDataStore data, PasswordEncoder passwords,
            SensitiveActionLimiter limiter, Clock clock) {
        this.users = users;
        this.data = data;
        this.passwords = passwords;
        this.limiter = limiter;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Profile profile(long userId) {
        return profileOf(load(userId));
    }

    @Transactional
    public Profile rename(long userId, String displayName) {
        AppUser user = load(userId);
        user.rename(AccountService.cleanDisplayName(displayName));
        return profileOf(users.save(user));
    }

    /**
     * Sets a new password and signs out every other device. The session that asked stays: its refresh token is the
     * one kept. A token that is missing or belongs to someone else keeps nothing, so every session ends.
     */
    @Transactional
    public void changePassword(long userId, String currentPassword, String newPassword, String currentRefreshToken) {
        limiter.check(userId, "change-password");
        AppUser user = load(userId);
        requirePassword(user, currentPassword);
        AccountService.validatePassword(newPassword);
        if (newPassword.equals(currentPassword)) {
            throw new AccountService.InvalidRegistrationException("the new password must be different from the current one");
        }
        user.changePasswordHash(passwords.encode(newPassword));
        users.save(user);
        String keep = currentRefreshToken == null || currentRefreshToken.isBlank()
                ? null : RefreshTokenService.hash(currentRefreshToken);
        data.endSessionsExcept(userId, keep);
    }

    @Transactional
    public void signOutEverywhere(long userId) {
        limiter.check(userId, "sign-out-everywhere");
        load(userId);
        data.endSessionsExcept(userId, null);
    }

    @Transactional(readOnly = true)
    public List<JdbcAccountDataStore.SignIn> signIns(long userId) {
        load(userId);
        return data.recentSignIns(userId);
    }

    @Transactional
    public void delete(long userId, String password) {
        limiter.check(userId, "delete-account");
        requirePassword(load(userId), password);
        data.deleteAllOf(userId);
    }

    @Transactional(readOnly = true)
    public Export export(long userId) {
        limiter.check(userId, "export");
        Profile profile = profileOf(load(userId));
        return new Export(clock.instant(), profile, data.recentSignIns(userId), data.progressOf(userId),
                data.writtenAnswersOf(userId));
    }

    private AppUser load(long userId) {
        return users.findById(userId).orElseThrow(AccountGoneException::new);
    }

    private Profile profileOf(AppUser user) {
        return new Profile(user.getEmail(), user.getDisplayName(), user.getCreatedAt(),
                data.countLiveSessions(user.getId(), clock.instant()));
    }

    private void requirePassword(AppUser user, String password) {
        if (password == null || !passwords.matches(password, user.getPasswordHash())) {
            throw new WrongPasswordException();
        }
    }

    public static class WrongPasswordException extends RuntimeException {
        public WrongPasswordException() {
            super("the password is not correct");
        }
    }

    /** The token is valid but the account behind it no longer exists. */
    public static class AccountGoneException extends RuntimeException {
        public AccountGoneException() {
            super("this account no longer exists");
        }
    }
}
