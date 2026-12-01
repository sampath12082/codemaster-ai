package com.codemaster.practice;

import com.codemaster.quiz.QuizService;
import com.fasterxml.jackson.databind.JsonNode;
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

    /** A code question takes {@code code}; a quiz question takes {@code answer}. Send one, never both. */
    public record SubmitRequest(String code, JsonNode answer) {
    }

    private final AttemptService attempts;
    private final QuizService quizzes;

    public PracticeController(AttemptService attempts, QuizService quizzes) {
        this.attempts = attempts;
        this.quizzes = quizzes;
    }

    @PostMapping("/attempts")
    public ResponseEntity<Map<String, String>> start(@PathVariable String id, Principal principal) {
        attempts.start(principal.getName(), id);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("questionId", id));
    }

    /** Returns an AttemptService.SubmissionResult for code, or a QuizSubmissionResult for a quiz. */
    @PostMapping("/submissions")
    public Object submit(@PathVariable String id, @RequestBody SubmitRequest request, Principal principal) {
        if (quizzes.handles(id)) {
            if (request.code() != null) {
                throw new AttemptService.InvalidSubmissionException("this question takes an answer, not code");
            }
            return quizzes.submit(principal.getName(), id, request.answer());
        }
        if (request.answer() != null) {
            if (request.code() != null) {
                throw new AttemptService.InvalidSubmissionException("this question takes code, not an answer");
            }
            // No code was sent: the code path reports an unknown id as 404, and a known code question as "code is required".
            return attempts.submit(principal.getName(), id, null);
        }
        return attempts.submit(principal.getName(), id, request.code());
    }

    /** Runs the visible tests only. Records no attempt and no progress. */
    @PostMapping("/sample-runs")
    public AttemptService.SubmissionResult sampleRun(@PathVariable String id, @RequestBody SubmitRequest request) {
        if (quizzes.handles(id)) {
            throw new AttemptService.UnsupportedQuestionException("Sample runs are for code questions only.");
        }
        return attempts.runSamples(id, request.code());
    }

    public record CustomRunRequest(String code, String input) {
    }

    /** Runs the learner's code on an input they type. Records no attempt and no progress. */
    @PostMapping("/custom-runs")
    public com.codemaster.feedback.SubmissionFeedback.CustomRunResult customRun(@PathVariable String id,
            @RequestBody CustomRunRequest request) {
        if (quizzes.handles(id)) {
            throw new AttemptService.UnsupportedQuestionException("Custom input is for code questions only.");
        }
        return attempts.runCustom(id, request.code(), request.input());
    }

    @ExceptionHandler(AttemptService.QuestionNotFoundException.class)
    ResponseEntity<Map<String, String>> notFound(AttemptService.QuestionNotFoundException e) {
        return error(HttpStatus.NOT_FOUND, "QUESTION_NOT_FOUND", e.getMessage());
    }

    @ExceptionHandler(AttemptService.UnsupportedQuestionException.class)
    ResponseEntity<Map<String, String>> unsupported(AttemptService.UnsupportedQuestionException e) {
        return error(HttpStatus.BAD_REQUEST, "UNSUPPORTED_QUESTION", e.getMessage());
    }

    @ExceptionHandler(AttemptService.InvalidSubmissionException.class)
    ResponseEntity<Map<String, String>> invalid(AttemptService.InvalidSubmissionException e) {
        return error(HttpStatus.BAD_REQUEST, "INVALID_SUBMISSION", e.getMessage());
    }

    @ExceptionHandler(AttemptService.GraderUnavailableException.class)
    ResponseEntity<Map<String, String>> unavailable(AttemptService.GraderUnavailableException e) {
        return error(HttpStatus.SERVICE_UNAVAILABLE, "GRADER_UNAVAILABLE", e.getMessage());
    }

    /** Every error body has a readable message and a stable code the web app maps to advice. */
    static ResponseEntity<Map<String, String>> error(HttpStatus status, String code, String message) {
        return ResponseEntity.status(status).body(Map.of("error", message, "code", code));
    }
}
