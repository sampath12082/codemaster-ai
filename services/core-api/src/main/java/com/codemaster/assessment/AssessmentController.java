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
 * Report notes for a question. Signed-in learners only, and only after they have submitted that question:
 * 403 ASSESSMENT_LOCKED before that. The question list and question detail never carry these notes.
 */
@RestController
@RequestMapping("/api/v1/questions/{id}/assessment")
public class AssessmentController {

    private final AssessmentService assessments;

    public AssessmentController(AssessmentService assessments) {
        this.assessments = assessments;
    }

    @GetMapping
    public AssessmentNotes notes(@PathVariable String id, Principal principal) {
        return assessments.notesFor(principal.getName(), id);
    }

    @ExceptionHandler(AssessmentService.NotSubmittedException.class)
    ResponseEntity<Map<String, String>> locked(AssessmentService.NotSubmittedException e) {
        return error(HttpStatus.FORBIDDEN, "ASSESSMENT_LOCKED", e.getMessage());
    }

    @ExceptionHandler(AssessmentService.NoNotesException.class)
    ResponseEntity<Map<String, String>> none(AssessmentService.NoNotesException e) {
        return error(HttpStatus.NOT_FOUND, "NO_ASSESSMENT", e.getMessage());
    }

    @ExceptionHandler(AssessmentService.UnknownQuestionException.class)
    ResponseEntity<Map<String, String>> unknown(AssessmentService.UnknownQuestionException e) {
        return error(HttpStatus.NOT_FOUND, "QUESTION_NOT_FOUND", e.getMessage());
    }

    /** Every error body has a readable message and a stable code, as in the practice API. */
    private static ResponseEntity<Map<String, String>> error(HttpStatus status, String code, String message) {
        return ResponseEntity.status(status).body(Map.of("error", message, "code", code));
    }
}

