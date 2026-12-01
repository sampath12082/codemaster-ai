package com.codemaster.assessment;

import com.codemaster.practice.PracticeController;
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
        return PracticeController.error(HttpStatus.FORBIDDEN, "ASSESSMENT_LOCKED", e.getMessage());
    }

    @ExceptionHandler(AssessmentService.NoNotesException.class)
    ResponseEntity<Map<String, String>> none(AssessmentService.NoNotesException e) {
        return PracticeController.error(HttpStatus.NOT_FOUND, "NO_ASSESSMENT", e.getMessage());
    }

    @ExceptionHandler(AssessmentService.UnknownQuestionException.class)
    ResponseEntity<Map<String, String>> unknown(AssessmentService.UnknownQuestionException e) {
        return PracticeController.error(HttpStatus.NOT_FOUND, "QUESTION_NOT_FOUND", e.getMessage());
    }
}
