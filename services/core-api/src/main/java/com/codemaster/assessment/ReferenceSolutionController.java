package com.codemaster.assessment;

import java.security.Principal;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The reference solution of a coding question. Signed-in learners only, and only after they have passed that
 * question: 403 SOLUTION_LOCKED otherwise, 404 NO_REFERENCE_SOLUTION for quiz, written and other items.
 */
@RestController
@RequestMapping("/api/v1/questions/{id}/reference-solution")
public class ReferenceSolutionController {

    private final ReferenceSolutionService solutions;

    public ReferenceSolutionController(ReferenceSolutionService solutions) {
        this.solutions = solutions;
    }

    @GetMapping
    public ReferenceSolution solution(@PathVariable String id, Principal principal) {
        return solutions.solutionFor(principal.getName(), id);
    }

    @ExceptionHandler(ReferenceSolutionService.NotPassedException.class)
    ResponseEntity<Map<String, String>> locked(ReferenceSolutionService.NotPassedException e) {
        return error(HttpStatus.FORBIDDEN, "SOLUTION_LOCKED", e.getMessage());
    }

    @ExceptionHandler(ReferenceSolutionService.NoReferenceException.class)
    ResponseEntity<Map<String, String>> none(ReferenceSolutionService.NoReferenceException e) {
        return error(HttpStatus.NOT_FOUND, "NO_REFERENCE_SOLUTION", e.getMessage());
    }

    @ExceptionHandler(ReferenceSolutionService.UnknownQuestionException.class)
    ResponseEntity<Map<String, String>> unknown(ReferenceSolutionService.UnknownQuestionException e) {
        return error(HttpStatus.NOT_FOUND, "QUESTION_NOT_FOUND", e.getMessage());
    }

    /** Every error body has a readable message and a stable code, as in the practice API. */
    private static ResponseEntity<Map<String, String>> error(HttpStatus status, String code, String message) {
        return ResponseEntity.status(status).body(Map.of("error", message, "code", code));
    }
}
