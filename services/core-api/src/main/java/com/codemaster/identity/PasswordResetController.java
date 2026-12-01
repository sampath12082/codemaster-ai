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
public class PasswordResetController {

    public record ForgotRequest(String email) {
    }

    public record ResetRequest(String token, String password) {
    }

    private final PasswordResetService resets;

    public PasswordResetController(PasswordResetService resets) {
        this.resets = resets;
    }

    /** Always 202 with the same body, so the answer does not show which addresses have accounts. */
    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgot(@RequestBody ForgotRequest request) {
        resets.request(request.email());
        return ResponseEntity.accepted()
                .body(Map.of("message", "If that address has an account, a reset link is on its way."));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> reset(@RequestBody ResetRequest request) {
        resets.reset(request.token(), request.password());
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(PasswordResetService.InvalidResetTokenException.class)
    ResponseEntity<Map<String, String>> invalidToken(PasswordResetService.InvalidResetTokenException e) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(Map.of("error", e.getMessage(), "code", "RESET_TOKEN_INVALID"));
    }

    @ExceptionHandler(AccountService.InvalidRegistrationException.class)
    ResponseEntity<Map<String, String>> weakPassword(AccountService.InvalidRegistrationException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage(), "code", "PASSWORD_INVALID"));
    }
}
