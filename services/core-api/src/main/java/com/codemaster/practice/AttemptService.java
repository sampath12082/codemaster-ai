package com.codemaster.practice;

import com.codemaster.catalog.Grading;
import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.catalog.QuestionView;
import com.codemaster.progress.Difficulty;
import com.codemaster.progress.EventType;
import com.codemaster.progress.ProgressEvent;
import com.codemaster.progress.ProgressRecorder;
import com.codemaster.runner.ContainerRunner;
import com.codemaster.runner.ExecutionResult;
import com.codemaster.runner.ExecutionSpec;
import com.codemaster.runner.Language;
import com.codemaster.runner.Limits;
import java.time.Clock;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Starts attempts and grades submissions on the server. A learner's result is recorded only when the
 * runner actually graded the code. Infrastructure failures are never recorded as passes or fails.
 */
@Service
public class AttemptService {

    static final String JAVA_IMAGE = "eclipse-temurin:21";
    static final String PYTHON_IMAGE = "python:3.12-slim";
    static final int MAX_CODE_CHARS = 20_000;

    private final QuestionCatalog catalog;
    private final ContainerRunner runner;
    private final ProgressRecorder recorder;
    private final Clock clock;

    public AttemptService(QuestionCatalog catalog, ContainerRunner runner, ProgressRecorder recorder, Clock clock) {
        this.catalog = catalog;
        this.runner = runner;
        this.recorder = recorder;
        this.clock = clock;
    }

    /** The learner-facing result. Hidden test counts are included, but not which tests they were. */
    public record SubmissionResult(
            String status,
            boolean passedAll,
            int passed,
            int failed,
            List<String> compileMessages) {
    }

    @Transactional
    public void start(String userId, String questionId) {
        QuestionView view = view(questionId);
        recorder.record(new ProgressEvent(userId, EventType.ATTEMPT_STARTED, questionId,
                skillOf(view), null, difficultyOf(view), null, clock.instant()));
    }

    @Transactional
    public SubmissionResult submit(String userId, String questionId, String code) {
        QuestionView view = view(questionId);
        Grading grading = catalog.grading(questionId)
                .orElseThrow(() -> new QuestionNotFoundException(questionId));
        Language language;
        String image;
        switch (grading.technology()) {
            case "JAVA" -> {
                language = Language.JAVA;
                image = JAVA_IMAGE;
            }
            case "PYTHON" -> {
                language = Language.PYTHON;
                image = PYTHON_IMAGE;
            }
            default -> throw new UnsupportedQuestionException(questionId + " is " + grading.technology()
                    + ", which the runner cannot grade yet");
        }
        if (grading.entryMethod() == null) {
            throw new IllegalStateException("question " + questionId + " has no entry method in its signature");
        }
        if (code == null || code.isBlank()) {
            throw new InvalidSubmissionException("code is required");
        }
        if (code.length() > MAX_CODE_CHARS) {
            throw new InvalidSubmissionException("code must be at most " + MAX_CODE_CHARS + " characters");
        }

        ExecutionResult result = runner.run(new ExecutionSpec(
                image, language, code, grading.tests(), Limits.hidden(), grading.entryMethod()));

        if (result.status() == ExecutionResult.Status.INTERNAL_ERROR) {
            // Nothing was graded, so nothing is recorded. The learner can try again.
            throw new GraderUnavailableException(result.stderr());
        }

        boolean passed = result.allPassed();
        recorder.record(new ProgressEvent(userId,
                passed ? EventType.SUBMISSION_PASSED : EventType.SUBMISSION_FAILED,
                questionId, skillOf(view), null, difficultyOf(view), null, clock.instant()));
        return new SubmissionResult(result.status().name(), passed, result.passed(), result.failed(),
                result.compileMessages());
    }

    private QuestionView view(String questionId) {
        return catalog.find(questionId).orElseThrow(() -> new QuestionNotFoundException(questionId));
    }

    private static String skillOf(QuestionView view) {
        return view.skills().get(0);
    }

    private static Difficulty difficultyOf(QuestionView view) {
        return Difficulty.valueOf(view.difficulty());
    }

    public static class QuestionNotFoundException extends RuntimeException {
        public QuestionNotFoundException(String id) {
            super("no question with id " + id);
        }
    }

    public static class UnsupportedQuestionException extends RuntimeException {
        public UnsupportedQuestionException(String message) {
            super(message);
        }
    }

    public static class InvalidSubmissionException extends RuntimeException {
        public InvalidSubmissionException(String message) {
            super(message);
        }
    }

    public static class GraderUnavailableException extends RuntimeException {
        public GraderUnavailableException(String detail) {
            super("the grader is not available right now, so this submission was not graded");
        }
    }
}
