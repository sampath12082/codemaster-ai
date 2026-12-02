package com.codemaster.identity;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Registration and sign-in with email and password. */
@Service
public class AccountService {

    static final int MIN_PASSWORD_LENGTH = 12;
    /** BCrypt only uses the first 72 bytes, so longer passwords would be silently truncated. */
    static final int MAX_PASSWORD_BYTES = 72;
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final AppUserRepository users;
    private final PasswordEncoder passwords;
    private final Clock clock;

    public AccountService(AppUserRepository users, PasswordEncoder passwords, Clock clock) {
        this.users = users;
        this.passwords = passwords;
        this.clock = clock;
    }

    @Transactional
    public AppUser register(String email, String displayName, String password) {
        String normalised = normaliseEmail(email);
        String cleanName = cleanDisplayName(displayName);
        validatePassword(password);
        if (users.findByEmail(normalised).isPresent()) {
            throw new EmailAlreadyRegisteredException();
        }
        return users.save(new AppUser(normalised, cleanName,
                passwords.encode(password), clock.instant()));
    }

    @Transactional(readOnly = true)
    public AppUser authenticate(String email, String password) {
        AppUser user = users.findByEmail(normaliseEmail(email))
                .orElseThrow(InvalidCredentialsException::new);
        if (password == null || !passwords.matches(password, user.getPasswordHash())) {
            throw new InvalidCredentialsException();
        }
        return user;
    }

    static String cleanDisplayName(String displayName) {
        if (displayName == null || displayName.isBlank() || displayName.trim().length() > 100) {
            throw new InvalidRegistrationException("displayName must be 1 to 100 characters");
        }
        return displayName.trim();
    }

    static String normaliseEmail(String email) {
        if (email == null || !EMAIL.matcher(email.trim()).matches() || email.trim().length() > 254) {
            throw new InvalidRegistrationException("email is not a valid address");
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }

    static void validatePassword(String password) {
        if (password == null || password.length() < MIN_PASSWORD_LENGTH) {
            throw new InvalidRegistrationException("password must be at least " + MIN_PASSWORD_LENGTH + " characters");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_PASSWORD_BYTES) {
            throw new InvalidRegistrationException("password must be at most " + MAX_PASSWORD_BYTES + " bytes");
        }
    }

    public static class InvalidRegistrationException extends RuntimeException {
        public InvalidRegistrationException(String message) {
            super(message);
        }
    }

    public static class EmailAlreadyRegisteredException extends RuntimeException {
        public EmailAlreadyRegisteredException() {
            super("email is already registered");
        }
    }

    /** Same message for an unknown email and a wrong password, so accounts cannot be probed. */
    public static class InvalidCredentialsException extends RuntimeException {
        public InvalidCredentialsException() {
            super("email or password is incorrect");
        }
    }
}
