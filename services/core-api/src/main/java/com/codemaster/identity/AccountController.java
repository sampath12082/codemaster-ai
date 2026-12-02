package com.codemaster.identity;

import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** The signed-in learner's own account. Every route needs a valid access token. */
@RestController
@RequestMapping("/api/v1/account")
public class AccountController {

    public record RenameRequest(String displayName) {
    }

    public record ChangePasswordRequest(String currentPassword, String newPassword, String refreshToken) {
    }

    public record DeleteRequest(String password) {
    }

    private final AccountSettingsService settings;

    public AccountController(AccountSettingsService settings) {
        this.settings = settings;
    }

    @GetMapping
    public AccountSettingsService.Profile profile(Principal principal) {
        return settings.profile(id(principal));
    }

    @PutMapping("/display-name")
    public AccountSettingsService.Profile rename(Principal principal, @RequestBody RenameRequest request) {
        return settings.rename(id(principal), request.displayName());
    }

    @PostMapping("/change-password")
    public ResponseEntity<Void> changePassword(Principal principal, @RequestBody ChangePasswordRequest request) {
        settings.changePassword(id(principal), request.currentPassword(), request.newPassword(), request.refreshToken());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/sign-out-everywhere")
    public ResponseEntity<Void> signOutEverywhere(Principal principal) {
        settings.signOutEverywhere(id(principal));
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/sign-ins")
    public List<JdbcAccountDataStore.SignIn> signIns(Principal principal) {
        return settings.signIns(id(principal));
    }

    @DeleteMapping
    public ResponseEntity<Void> delete(Principal principal, @RequestBody DeleteRequest request) {
        settings.delete(id(principal), request.password());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/export")
    public ResponseEntity<AccountSettingsService.Export> export(Principal principal) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"codemaster-my-data.json\"")
                .body(settings.export(id(principal)));
    }

    private static long id(Principal principal) {
        try {
            return Long.parseLong(principal.getName());
        } catch (NumberFormatException e) {
            throw new AccountSettingsService.AccountGoneException();
        }
    }

    @ExceptionHandler(AccountSettingsService.WrongPasswordException.class)
    ResponseEntity<Map<String, String>> wrongPassword(AccountSettingsService.WrongPasswordException e) {
        // 403, not 401: the web client treats 401 as an ended sign-in.
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("error", "The password is not correct.", "code", "PASSWORD_WRONG"));
    }

    @ExceptionHandler(AccountService.InvalidRegistrationException.class)
    ResponseEntity<Map<String, String>> invalid(AccountService.InvalidRegistrationException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage(), "code", "INPUT_INVALID"));
    }

    @ExceptionHandler(SensitiveActionLimiter.TooManyAttemptsException.class)
    ResponseEntity<Map<String, String>> tooMany(SensitiveActionLimiter.TooManyAttemptsException e) {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header(HttpHeaders.RETRY_AFTER, String.valueOf(e.retryAfterSeconds()))
                .body(Map.of("error", e.getMessage(), "code", "TOO_MANY_ATTEMPTS"));
    }

    @ExceptionHandler(AccountSettingsService.AccountGoneException.class)
    ResponseEntity<Map<String, String>> gone(AccountSettingsService.AccountGoneException e) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", e.getMessage()));
    }
}
