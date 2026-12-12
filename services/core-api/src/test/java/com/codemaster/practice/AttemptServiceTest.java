package com.codemaster.practice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.progress.EventType;
import com.codemaster.progress.ProgressEvent;
import com.codemaster.progress.ProgressRecorder;
import com.codemaster.runner.ContainerRunner;
import com.codemaster.runner.ExecutionResult;
import com.codemaster.runner.ExecutionSpec;
import com.codemaster.runner.Language;
import com.codemaster.runner.SqlExecutionSpec;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class AttemptServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-30T05:00:00Z");
    private static final String TWO_SUM = "java-004-two-sum";
    private static final String CODE = "public class Solution { public int[] twoSum(int[] n, int t) { return new int[]{0,1}; } }";

    private final List<ProgressEvent> recorded = new ArrayList<>();
    private final List<ExecutionSpec> specs = new ArrayList<>();
    private ExecutionResult next = completed(2, 0);

    private final ProgressRecorder recorder = recorded::add;
    private final ContainerRunner runner = spec -> {
        specs.add(spec);
        return next;
    };
    private final AttemptService service = new AttemptService(
            QuestionCatalog.fromDirectory(Path.of("../../content"), true),
            runner, recorder, Clock.fixed(NOW, ZoneOffset.UTC));

    private static ExecutionResult completed(int passed, int failed) {
        return new ExecutionResult(ExecutionResult.Status.COMPLETED, true, passed, failed, 10, 0, "", "", List.of());
    }

    @Test
    void startRecordsAnAttemptStartedEvent() {
        service.start("alice", TWO_SUM);

        assertThat(recorded).singleElement().satisfies(e -> {
            assertThat(e.type()).isEqualTo(EventType.ATTEMPT_STARTED);
            assertThat(e.questionId()).isEqualTo(TWO_SUM);
            assertThat(e.skillId()).isEqualTo("collections");
        });
    }

    @Test
    void allTestsPassingRecordsASubmissionPass() {
        var result = service.submit("alice", TWO_SUM, CODE);

        assertThat(result.passedAll()).isTrue();
        assertThat(recorded).singleElement().satisfies(e -> assertThat(e.type()).isEqualTo(EventType.SUBMISSION_PASSED));
    }

    @Test
    void anyFailureRecordsASubmissionFail() {
        next = completed(1, 1);

        var result = service.submit("alice", TWO_SUM, CODE);

        assertThat(result.passedAll()).isFalse();
        assertThat(result.failed()).isEqualTo(1);
        assertThat(recorded).singleElement().satisfies(e -> assertThat(e.type()).isEqualTo(EventType.SUBMISSION_FAILED));
    }

    @Test
    void timeoutAndCompileErrorCountAsFailedNotPassed() {
        next = new ExecutionResult(ExecutionResult.Status.TIMEOUT, true, 0, 3, 15000, 0, "", "", List.of());
        service.submit("alice", TWO_SUM, CODE);
        next = new ExecutionResult(ExecutionResult.Status.COMPILE_ERROR, false, 0, 3, 5, 0, "", "", List.of("';' expected"));
        var compile = service.submit("alice", TWO_SUM, CODE);

        assertThat(recorded).hasSize(2).allSatisfy(e -> assertThat(e.type()).isEqualTo(EventType.SUBMISSION_FAILED));
        assertThat(compile.compileMessages()).containsExactly("';' expected");
    }

    @Test
    void infrastructureFailureRecordsNothingAndSaysSo() {
        next = new ExecutionResult(ExecutionResult.Status.INTERNAL_ERROR, false, 0, 3, 0, 0, "", "docker missing", List.of());

        assertThatThrownBy(() -> service.submit("alice", TWO_SUM, CODE))
                .isInstanceOf(AttemptService.GraderUnavailableException.class);
        assertThat(recorded).isEmpty();
    }

    @Test
    void theRunnerReceivesHiddenTestsAndTheEntryMethodButTheResultDoesNot() {
        var result = service.submit("alice", TWO_SUM, CODE);

        ExecutionSpec spec = specs.get(0);
        assertThat(spec.entryMethod()).isEqualTo("twoSum");
        assertThat(spec.tests()).anyMatch(t -> t.hidden());
        assertThat(result.toString()).doesNotContain("hidden", "twoSum(");
    }

    @Test
    void unknownQuestionIsNotFound() {
        assertThatThrownBy(() -> service.submit("alice", "nope", CODE))
                .isInstanceOf(AttemptService.QuestionNotFoundException.class);
        assertThatThrownBy(() -> service.start("alice", "nope"))
                .isInstanceOf(AttemptService.QuestionNotFoundException.class);
    }

    @Test
    void pythonQuestionsRunOnThePythonImage() {
        service.submit("alice", "python-001-count-words", "def count_words(t): return {}");

        assertThat(specs).hasSize(1);
        assertThat(specs.get(0).language()).isEqualTo(Language.PYTHON);
        assertThat(specs.get(0).image()).isEqualTo(AttemptService.PYTHON_IMAGE);
        assertThat(specs.get(0).entryMethod()).isEqualTo("count_words");
    }

    @Test
    void sqlQuestionsAreNotGradedWithoutASqlRunner() {
        assertThatThrownBy(() -> service.submit("alice", "sql-001-filter-and-order", "SELECT 1"))
                .isInstanceOf(AttemptService.GraderUnavailableException.class);
        assertThat(specs).isEmpty();
        assertThat(recorded).isEmpty();
    }

    @Test
    void sqlQuestionsSendTheSetupToTheSqlRunnerAndRecordThePass() {
        List<SqlExecutionSpec> sqlSpecs = new ArrayList<>();
        ContainerRunner sql = new ContainerRunner() {
            @Override
            public ExecutionResult run(ExecutionSpec spec) {
                throw new AssertionError("SQL must not go to the code runner");
            }

            @Override
            public ExecutionResult runSql(SqlExecutionSpec spec) {
                sqlSpecs.add(spec);
                return completed(1, 0);
            }
        };
        var sqlService = new AttemptService(QuestionCatalog.fromDirectory(Path.of("../../content"), true),
                sql, recorder, Clock.fixed(NOW, ZoneOffset.UTC));

        var result = sqlService.submit("alice", "sql-001-filter-and-order", "SELECT title FROM questions");

        assertThat(result.passedAll()).isTrue();
        assertThat(sqlSpecs).singleElement().satisfies(spec -> {
            assertThat(spec.setup()).contains("CREATE TABLE questions");
            assertThat(spec.tests()).singleElement().satisfies(t -> assertThat(t.ordered()).isTrue());
        });
        assertThat(recorded).singleElement().satisfies(e -> assertThat(e.type()).isEqualTo(EventType.SUBMISSION_PASSED));
    }

    @Test
    void emptyOrOversizedCodeIsRejectedBeforeRunning() {
        assertThatThrownBy(() -> service.submit("alice", TWO_SUM, "  "))
                .isInstanceOf(AttemptService.InvalidSubmissionException.class);
        assertThatThrownBy(() -> service.submit("alice", TWO_SUM, "x".repeat(AttemptService.MAX_CODE_CHARS + 1)))
                .isInstanceOf(AttemptService.InvalidSubmissionException.class);
        assertThat(specs).isEmpty();
    }
}
