package com.codemaster.identity;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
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

    private final AccountService accounts;
    private final TokenService tokens;

    public AuthController(AccountService accounts, TokenService tokens) {
        this.accounts = accounts;
        this.tokens = tokens;
    }

    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> register(@RequestBody RegisterRequest request) {
        AppUser user = accounts.register(request.email(), request.displayName(), request.password());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(Map.of("id", user.getId(), "email", user.getEmail()));
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody LoginRequest request) {
        AppUser user = accounts.authenticate(request.email(), request.password());
        return ResponseEntity.ok(Map.of(
                "token", tokens.issue(user),
                "tokenType", "Bearer",
                "expiresInSeconds", TokenService.LIFETIME.toSeconds()));
    }

    @ExceptionHandler(AccountService.InvalidRegistrationException.class)
    ResponseEntity<Map<String, String>> badRegistration(AccountService.InvalidRegistrationException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler(AccountService.EmailAlreadyRegisteredException.class)
    ResponseEntity<Map<String, String>> duplicate(AccountService.EmailAlreadyRegisteredException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler(AccountService.InvalidCredentialsException.class)
    ResponseEntity<Map<String, String>> invalidCredentials(AccountService.InvalidCredentialsException e) {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", e.getMessage()));
    }
}
