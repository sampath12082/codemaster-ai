package com.codemaster.practice;

import com.codemaster.catalog.Grading;
import com.codemaster.feedback.Explanations;
import com.codemaster.feedback.SubmissionFeedback;
import com.codemaster.runner.TestCase;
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
import com.codemaster.runner.SqlExecutionSpec;
import com.codemaster.runner.SqlTest;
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
    static final String SQL_SERVER = "SQL_SERVER";
    static final String SQL_IMAGE = "mcr.microsoft.com/mssql/server:2022-latest";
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

    /**
     * The learner-facing result. Hidden tests appear only as a number and an outcome label, never with their
     * input, value or error. Sample runs use the same shape and list only the visible tests.
     */
    public record SubmissionResult(
            String status,
            boolean passedAll,
            int passed,
            int failed,
            List<String> compileMessages,
            List<SubmissionFeedback.CompileIssueView> compileIssues,
            List<SubmissionFeedback.Diagnostic> diagnostics,
            List<SubmissionFeedback.TestView> tests,
            Explanations.Notice notice) {
    }

    /** Longest custom input a learner may type. The runner's output limit still applies to what it prints. */
    static final int MAX_CUSTOM_INPUT_CHARS = 500;

    /**
     * Runs the learner's code on the input they typed. Records nothing. The container gets only the learner's
     * code and that input: no expected value and no hidden test exists in this run.
     */
    public SubmissionFeedback.CustomRunResult runCustom(String questionId, String code, String input) {
        view(questionId);
        Grading grading = catalog.grading(questionId)
                .orElseThrow(() -> new QuestionNotFoundException(questionId));
        if (SPRING_BOOT.equals(grading.technology())) {
            throw new UnsupportedQuestionException("Custom input is not available for this question yet.");
        }
        if (isSql(grading)) {
            throw new UnsupportedQuestionException("Custom input is not available for SQL questions.");
        }
        Target target = target(questionId, grading);
        checkCode(code);
        if (input == null || input.isBlank()) {
            throw new InvalidSubmissionException("type an input to run, for example the arguments of the call");
        }
        if (input.length() > MAX_CUSTOM_INPUT_CHARS) {
            throw new InvalidSubmissionException("the input must be at most " + MAX_CUSTOM_INPUT_CHARS + " characters");
        }
        ExecutionResult result = runner.runCustom(new ExecutionSpec(target.image(), target.language(), code,
                List.of(new TestCase(input.strip(), "", false)), Limits.sample(), grading.entryMethod()));
        if (result.status() == ExecutionResult.Status.INTERNAL_ERROR) {
            throw new GraderUnavailableException(result.stderr());
        }
        return SubmissionFeedback.custom(result, target.language(), SAMPLE_TIMEOUT_SECONDS);
    }

    /** Language and image for a runner-graded technology. */
    private record Target(Language language, String image) {
    }

    /** Timeouts quoted to learners, in seconds: the sample run and the full grade use different limits. */
    static final int SAMPLE_TIMEOUT_SECONDS = 10;
    static final int GRADE_TIMEOUT_SECONDS = 15;

    /**
     * Runs only the visible tests, for the "run sample tests" action. Records no attempt and no progress, and
     * the hidden tests are not sent to the runner at all.
     */
    public SubmissionResult runSamples(String questionId, String code) {
        view(questionId);
        Grading grading = catalog.grading(questionId)
                .orElseThrow(() -> new QuestionNotFoundException(questionId));
        if (SPRING_BOOT.equals(grading.technology())) {
            throw new UnsupportedQuestionException("Sample runs are not available for this question yet. "
                    + "Submit to grade it.");
        }
        if (isSql(grading)) {
            checkCode(code);
            ExecutionResult result = runSql(questionId, grading, code,
                    grading.sqlTests().stream().filter(t -> !t.hidden()).toList());
            if (result.status() == ExecutionResult.Status.INTERNAL_ERROR) {
                throw new GraderUnavailableException(result.stderr());
            }
            return toResult(result, Language.SQL, SAMPLE_TIMEOUT_SECONDS);
        }
        Target target = target(questionId, grading);
        checkCode(code);
        List<TestCase> visible = grading.tests().stream().filter(t -> !t.hidden()).toList();
        if (visible.isEmpty()) {
            throw new UnsupportedQuestionException("This question has no sample tests. Submit to grade it.");
        }
        ExecutionResult result = runner.runSamples(new ExecutionSpec(target.image(), target.language(), code,
                visible, Limits.sample(), grading.entryMethod()));
        if (result.status() == ExecutionResult.Status.INTERNAL_ERROR) {
            throw new GraderUnavailableException(result.stderr());
        }
        return toResult(result, target.language(), SAMPLE_TIMEOUT_SECONDS);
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
        if (isSql(grading)) {
            checkCode(code);
            return recordGraded(userId, questionId, view,
                    runSql(questionId, grading, code, grading.sqlTests()), Language.SQL);
        }
        Target target = target(questionId, grading);
        if (grading.entryMethod() == null) {
            throw new IllegalStateException("question " + questionId + " has no entry method in its signature");
        }
        checkCode(code);

        ExecutionResult result = runner.run(new ExecutionSpec(
                target.image(), target.language(), code, grading.tests(), Limits.hidden(), grading.entryMethod()));
        return recordGraded(userId, questionId, view, result, target.language());
    }

    private static boolean isSql(Grading grading) {
        return SQL_SERVER.equals(grading.technology()) && "sql-server-docker".equals(grading.grader());
    }

    private ExecutionResult runSql(String questionId, Grading grading, String code, List<SqlTest> tests) {
        if (grading.setup() == null || tests.isEmpty()) {
            throw new IllegalStateException("question " + questionId + " has no setup or expected rows");
        }
        return runner.runSql(new SqlExecutionSpec(SQL_IMAGE, code, grading.setup(), tests, Limits.sql()));
    }

    private static Target target(String questionId, Grading grading) {
        return switch (grading.technology()) {
            case "JAVA" -> new Target(Language.JAVA, JAVA_IMAGE);
            case "PYTHON" -> new Target(Language.PYTHON, PYTHON_IMAGE);
            default -> throw new UnsupportedQuestionException(questionId + " is " + grading.technology()
                    + ", which the runner cannot grade yet");
        };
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
        return recordGraded(userId, questionId, view, result, Language.JAVA);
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
    private SubmissionResult recordGraded(String userId, String questionId, QuestionView view,
            ExecutionResult result, Language language) {
        if (result.status() == ExecutionResult.Status.INTERNAL_ERROR) {
            // Nothing was graded, so nothing is recorded. The learner can try again.
            throw new GraderUnavailableException(result.stderr());
        }
        boolean passed = result.allPassed();
        recorder.record(new ProgressEvent(userId,
                passed ? EventType.SUBMISSION_PASSED : EventType.SUBMISSION_FAILED,
                questionId, skillOf(view), null, difficultyOf(view), null, clock.instant()));
        return toResult(result, language, GRADE_TIMEOUT_SECONDS);
    }

    /** Builds the learner-facing result. Used for graded runs and sample runs alike. */
    private static SubmissionResult toResult(ExecutionResult result, Language language, int timeoutSeconds) {
        return new SubmissionResult(result.status().name(), result.allPassed(), result.passed(), result.failed(),
                result.compileMessages(), SubmissionFeedback.compileIssues(result.compileIssues(), language),
                SubmissionFeedback.diagnostics(result.compileIssues()),
                SubmissionFeedback.tests(result.testReports(), language),
                SubmissionFeedback.notice(result, timeoutSeconds));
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
