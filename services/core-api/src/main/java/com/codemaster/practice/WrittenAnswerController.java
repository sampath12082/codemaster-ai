package com.codemaster.practice;

import java.security.Principal;
import java.util.Locale;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** Written answers for manual-review questions, and the learner's self-review against the model answer. */
@RestController
public class WrittenAnswerController {

    public record AnswerRequest(String body) {
    }

    public record ReviewRequest(String verdict) {
    }

    private final WrittenAnswerService answers;

    public WrittenAnswerController(WrittenAnswerService answers) {
        this.answers = answers;
    }

    @PostMapping("/api/v1/questions/{id}/written-answers")
    public ResponseEntity<WrittenAnswerService.SubmittedAnswer> submit(@PathVariable String id,
                                                                      @RequestBody AnswerRequest request,
                                                                      Principal principal) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(answers.submit(principal.getName(), id, request.body()));
    }

    @PostMapping("/api/v1/written-answers/{answerId}/self-review")
    public ResponseEntity<Map<String, String>> review(@PathVariable long answerId, @RequestBody ReviewRequest request,
                                                      Principal principal) {
        SelfVerdict verdict;
        try {
            verdict = SelfVerdict.valueOf(request.verdict() == null ? "" : request.verdict().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new AttemptService.InvalidSubmissionException("verdict must be MET, PARTLY_MET or NOT_MET");
        }
        answers.selfReview(principal.getName(), answerId, verdict);
        return ResponseEntity.ok(Map.of("verdict", verdict.name()));
    }

    @ExceptionHandler({AttemptService.QuestionNotFoundException.class, WrittenAnswerService.AnswerNotFoundException.class})
    ResponseEntity<Map<String, String>> notFound(RuntimeException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler({AttemptService.UnsupportedQuestionException.class, AttemptService.InvalidSubmissionException.class})
    ResponseEntity<Map<String, String>> badRequest(RuntimeException e) {
        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
    }

    @ExceptionHandler(WrittenAnswerService.AlreadyReviewedException.class)
    ResponseEntity<Map<String, String>> conflict(RuntimeException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("error", e.getMessage()));
    }
}
