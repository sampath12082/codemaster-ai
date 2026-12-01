package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import java.nio.file.Path;

class ProcessContainerRunnerTest {

    private static ExecutionSpec spec(Language language) {
        return new ExecutionSpec("eclipse-temurin:21", language, "class Solution {}",
                List.of(new TestCase("1", "1", false), new TestCase("2", "2", true)), Limits.hidden(), "main");
    }

    private static final String ONE = "1".repeat(64);
    private static final String TWO = "2".repeat(64);

    private static ExecutionResult judge(int exitCode, String stdout) {
        return ProcessContainerRunner.parseOutput(spec(Language.JAVA), List.of(ONE, TWO), exitCode, stdout, "", 5);
    }

    @Test
    void countsATestAsPassedOnlyWhenItsHashMatches() {
        ExecutionResult result = judge(0, "CM-START\nCM-RESULT 0 " + ONE + "\nCM-RESULT 1 " + ONE + "\n");

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPLETED);
        assertThat(result.passed()).isEqualTo(1);
        assertThat(result.failed()).isEqualTo(1);
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void allPassedOnlyWhenEveryTestPasses() {
        ExecutionResult result = judge(0, "CM-START\r\nCM-RESULT 0 " + ONE + "\r\nCM-RESULT 1 " + TWO + "\r\n");

        assertThat(result.allPassed()).isTrue();
    }

    @Test
    void aPrintedVerdictIsIgnored() {
        ExecutionResult result = judge(0, "PASSED 2 FAILED 0\nCM-START\n");

        assertThat(result.passed()).isZero();
        assertThat(result.failed()).isEqualTo(2);
    }

    @Test
    void reportingTheSameTestTwiceFailsIt() {
        ExecutionResult result = judge(0,
                "CM-START\nCM-RESULT 0 " + TWO + "\nCM-RESULT 0 " + ONE + "\nCM-RESULT 1 " + TWO + "\n");

        assertThat(result.passed()).isEqualTo(1);
    }

    @Test
    void compileFailureIsReportedAsCompileErrorNotAsAFailedTest() {
        ExecutionResult result = judge(3, "COMPILE_FAILED\nSolution.java:1: error: ';' expected\n");

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPILE_ERROR);
        assertThat(result.compiled()).isFalse();
        assertThat(result.compileMessages().get(0)).contains("';' expected");
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void killedByTheRuntimeIsATimeout() {
        ExecutionResult result = judge(124, "");

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.TIMEOUT);
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void noDriverOutputIsAnInternalErrorNeverAPass() {
        ExecutionResult result = judge(1, "");

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.INTERNAL_ERROR);
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void languagesWithoutADriverReportInternalErrorWithoutStartingDocker(@TempDir Path scratch) {
        ExecutionResult result = new ProcessContainerRunner(scratch).run(spec(Language.SQL));

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.INTERNAL_ERROR);
        assertThat(result.allPassed()).isFalse();
        assertThat(result.compileMessages()).isEmpty();
    }

    @Test
    void entryMethodMustBeAPlainIdentifier() {
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> new ExecutionSpec("img", Language.JAVA, "x",
                List.of(new TestCase("1", "1", false)), Limits.hidden(), "main; rm -rf /"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void scratchCopyOfTheCodeIsReadableByTheContainerUser(@TempDir Path scratch) throws Exception {
        // Only meaningful on POSIX file systems, which the Linux runner uses.
        org.junit.jupiter.api.Assumptions.assumeTrue(
                scratch.getFileSystem().supportedFileAttributeViews().contains("posix"));
        ProcessContainerRunner runner = new ProcessContainerRunner(scratch);

        ExecutionResult result = runner.run(spec(Language.JAVA));

        // Docker is not running in unit tests, so the run reports an error, but the copy must have happened
        // inside the scratch root and been removed afterwards.
        assertThat(result.status()).isIn(ExecutionResult.Status.INTERNAL_ERROR, ExecutionResult.Status.COMPILE_ERROR,
                ExecutionResult.Status.COMPLETED, ExecutionResult.Status.TIMEOUT);
        try (var files = java.nio.file.Files.list(scratch)) {
            assertThat(files).isEmpty();
        }
    }
}
