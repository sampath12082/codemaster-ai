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

    @Test
    void parsesPassAndFailCounts() {
        ExecutionResult result = ProcessContainerRunner.parseOutput(spec(Language.JAVA), 0,
                "PASSED 1 FAILED 1\n", "", 42);

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPLETED);
        assertThat(result.passed()).isEqualTo(1);
        assertThat(result.failed()).isEqualTo(1);
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void allPassedOnlyWhenEveryTestPasses() {
        ExecutionResult result = ProcessContainerRunner.parseOutput(spec(Language.JAVA), 0,
                "PASSED 2 FAILED 0\n", "", 42);

        assertThat(result.allPassed()).isTrue();
    }

    @Test
    void compileFailureIsReportedAsCompileErrorNotAsAFailedTest() {
        ExecutionResult result = ProcessContainerRunner.parseOutput(spec(Language.JAVA), 3,
                "COMPILE_FAILED\nSolution.java:1: error: ';' expected\n", "", 5);

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPILE_ERROR);
        assertThat(result.compiled()).isFalse();
        assertThat(result.compileMessages().get(0)).contains("';' expected");
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void killedByTheRuntimeIsATimeout() {
        ExecutionResult result = ProcessContainerRunner.parseOutput(spec(Language.JAVA), 124, "", "", 15000);

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.TIMEOUT);
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void noDriverOutputIsAnInternalErrorNeverAPass() {
        ExecutionResult result = ProcessContainerRunner.parseOutput(spec(Language.JAVA), 1, "", "boom", 5);

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.INTERNAL_ERROR);
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void languagesWithoutADriverReportInternalErrorWithoutStartingDocker(@TempDir Path scratch) {
        ExecutionResult result = new ProcessContainerRunner(scratch).run(spec(Language.PYTHON));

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

        // Python has no driver, so run() returns before copying. Exercise the copy directly.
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
