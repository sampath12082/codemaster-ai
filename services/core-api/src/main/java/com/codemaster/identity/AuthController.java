package com.codemaster.identity;

import java.time.Clock;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    public record RegisterRequest(String email, String displayName, String password) {
    }

    public record LoginRequest(String email, String password) {
    }

    public record RefreshRequest(String refreshToken) {
    }

    private final AccountService accounts;
    private final TokenService tokens;
    private final RefreshTokenService refreshTokens;
    private final JdbcAccountDataStore activity;
    private final Clock clock;

    public AuthController(AccountService accounts, TokenService tokens, RefreshTokenService refreshTokens,
            JdbcAccountDataStore activity, Clock clock) {
        this.accounts = accounts;
        this.tokens = tokens;
        this.refreshTokens = refreshTokens;
        this.activity = activity;
        this.clock = clock;
    }

    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> register(@RequestBody RegisterRequest request) {
        AppUser user = accounts.register(request.email(), request.displayName(), request.password());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of("id", user.getId(), "email", user.getEmail()));
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody LoginRequest request,
            @RequestHeader(value = "User-Agent", required = false) String userAgent) {
        AppUser user = accounts.authenticate(request.email(), request.password());
        // Only a short device label is kept, never the raw header or the address.
        activity.recordSignIn(user.getId(), clock.instant(), DeviceSummary.of(userAgent));
        return ResponseEntity.ok(tokenResponse(user));
    }

    /** Exchanges a refresh token for a new access token and a new refresh token. The old one stops working. */
    @PostMapping("/refresh")
    public ResponseEntity<Map<String, Object>> refresh(@RequestBody RefreshRequest request) {
        AppUser user = refreshTokens.rotate(request.refreshToken());
        return ResponseEntity.ok(tokenResponse(user));
    }

    /** Revokes the refresh token. Always returns 204, so it does not reveal whether a token was valid. */
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestBody RefreshRequest request) {
        refreshTokens.revoke(request.refreshToken());
        return ResponseEntity.noContent().build();
    }

    private Map<String, Object> tokenResponse(AppUser user) {
        RefreshTokenService.Issued refresh = refreshTokens.issue(user);
        return Map.of(
                "token", tokens.issue(user),
                "tokenType", "Bearer",
                "expiresInSeconds", TokenService.LIFETIME.toSeconds(),
                "refreshToken", refresh.token(),
                "refreshExpiresInSeconds", refresh.expiresInSeconds());
    }

    @ExceptionHandler(AccountService.InvalidRegistrationException.class)
    ResponseEntity<Map<String, String>> badRegistration(AccountService.InvalidRegistrationException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler(AccountService.EmailAlreadyRegisteredException.class)
    ResponseEntity<Map<String, String>> duplicate(AccountService.EmailAlreadyRegisteredException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler({AccountService.InvalidCredentialsException.class, RefreshTokenService.InvalidRefreshException.class})
    ResponseEntity<Map<String, String>> unauthorized(RuntimeException e) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", e.getMessage()));
    }
}
