package com.codemaster.practice;

import java.security.Principal;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Starting attempts and submitting code for signed-in learners (design section 9). */
@RestController
@RequestMapping("/api/v1/questions/{id}")
public class PracticeController {

    public record SubmitRequest(String code) {
    }

    private final AttemptService attempts;

    public PracticeController(AttemptService attempts) {
        this.attempts = attempts;
    }

    @PostMapping("/attempts")
    public ResponseEntity<Map<String, String>> start(@PathVariable String id, Principal principal) {
        attempts.start(principal.getName(), id);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("questionId", id));
    }

    @PostMapping("/submissions")
    public AttemptService.SubmissionResult submit(@PathVariable String id, @RequestBody SubmitRequest request,
                                                  Principal principal) {
        return attempts.submit(principal.getName(), id, request.code());
    }

    @ExceptionHandler(AttemptService.QuestionNotFoundException.class)
    ResponseEntity<Map<String, String>> notFound(AttemptService.QuestionNotFoundException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler({AttemptService.UnsupportedQuestionException.class, AttemptService.InvalidSubmissionException.class})
    ResponseEntity<Map<String, String>> badRequest(RuntimeException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler(AttemptService.GraderUnavailableException.class)
    ResponseEntity<Map<String, String>> unavailable(AttemptService.GraderUnavailableException e) {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(Map.of("error", e.getMessage()));
    }
}
