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
import com.codemaster.runner.HttpCheck;
import com.codemaster.runner.HttpExpectation;
import com.codemaster.runner.HttpRequest;
import com.codemaster.runner.SpringExecutionSpec;
import com.codemaster.runner.Language;
import com.codemaster.runner.Limits;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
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
    /** Offline images built by tools/spring-runner/build-images.ps1. */
    static final String SPRING_IMAGE = "codemaster/spring-runner:3.5";
    static final String SPRING_SECURITY_IMAGE = "codemaster/spring-runner-security:3.5";
    static final String SPRING_BOOT = "SPRING_BOOT";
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
        if (SPRING_BOOT.equals(grading.technology())) {
            return submitSpring(userId, questionId, view, grading, code);
        }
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
        checkCode(code);

        ExecutionResult result = runner.run(new ExecutionSpec(
                image, language, code, grading.tests(), Limits.hidden(), grading.entryMethod()));
        return recordGraded(userId, questionId, view, result);
    }

    /**
     * Grades a Spring submission: the learner's full file is compiled and run against the item's requests in
     * the runner image, and the server compares the reported responses. Tokens are issued for this run only.
     */
    private SubmissionResult submitSpring(String userId, String questionId, QuestionView view, Grading grading,
            String code) {
        String image = springImage(questionId, grading);
        if (grading.httpChecks().isEmpty()) {
            throw new IllegalStateException("question " + questionId + " has no HTTP checks to run");
        }
        checkCode(code);

        Instant now = clock.instant();
        List<HttpRequest> requests = new ArrayList<>();
        List<HttpExpectation> expectations = new ArrayList<>();
        for (HttpCheck check : grading.httpChecks()) {
            requests.add(check.request(now));
            expectations.add(check.expectation());
        }
        ExecutionResult result = runner.runSpring(
                new SpringExecutionSpec(image, code, requests, expectations, Limits.spring()));
        return recordGraded(userId, questionId, view, result);
    }

    private static String springImage(String questionId, Grading grading) {
        return switch (grading.grader()) {
            case "spring-mockmvc" -> SPRING_IMAGE;
            case "spring-mockmvc-security" -> SPRING_SECURITY_IMAGE;
            default -> throw new UnsupportedQuestionException(questionId + " uses grader " + grading.grader()
                    + ", which the runner cannot grade yet");
        };
    }

    private static void checkCode(String code) {
        if (code == null || code.isBlank()) {
            throw new InvalidSubmissionException("code is required");
        }
        if (code.length() > MAX_CODE_CHARS) {
            throw new InvalidSubmissionException("code must be at most " + MAX_CODE_CHARS + " characters");
        }
    }

    /** Records the attempt for a graded run. An internal error is not graded, so nothing is recorded. */
    private SubmissionResult recordGraded(String userId, String questionId, QuestionView view, ExecutionResult result) {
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
