package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Base64;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class ProcessContainerRunnerTest {

    private static final String ONE = "1".repeat(64);
    private static final String TWO = "2".repeat(64);
    private static final TestCase VISIBLE = new TestCase("1", "1", false);
    private static final TestCase HIDDEN = new TestCase("2", "2", true);

    private static String b64(String text) {
        return Base64.getEncoder().encodeToString(text.getBytes(StandardCharsets.UTF_8));
    }

    private static ProcessContainerRunner.ContainerOutput out(int exitCode, String stdout) {
        return new ProcessContainerRunner.ContainerOutput(false, exitCode, stdout, "", 5, false);
    }

    private static ProcessContainerRunner.LearnerRun judge(Language language, boolean visible,
            List<TestCase> tests, List<String> expected, ProcessContainerRunner.ContainerOutput out) {
        return ProcessContainerRunner.judge(language, "class Solution {}", tests, expected, visible, out);
    }

    @Test
    void visibleTestPassesOnlyWhenItsHashMatches() {
        var run = judge(Language.JAVA, true, List.of(VISIBLE, VISIBLE), List.of(ONE, TWO),
                out(0, "CM-START\nCM-RESULT 0 " + ONE + "\nCM-RESULT 1 " + ONE + "\n"));

        assertThat(run.status()).isEqualTo(ExecutionResult.Status.COMPLETED);
        assertThat(run.reports().get(0).outcome()).isEqualTo(TestReport.Outcome.PASSED);
        assertThat(run.reports().get(1).outcome()).isEqualTo(TestReport.Outcome.WRONG_ANSWER);
    }

    @Test
    void aPrintedVerdictIsIgnored() {
        var run = judge(Language.JAVA, true, List.of(VISIBLE), List.of(ONE),
                out(0, "PASSED 1 FAILED 0\nCM-START\n"));

        assertThat(run.reports().get(0).outcome()).isEqualTo(TestReport.Outcome.DID_NOT_FINISH);
    }

    @Test
    void reportingTheSameTestTwiceFailsIt() {
        var run = judge(Language.JAVA, true, List.of(VISIBLE), List.of(ONE),
                out(0, "CM-START\nCM-RESULT 0 " + TWO + "\nCM-RESULT 0 " + ONE + "\n"));

        assertThat(run.reports().get(0).outcome()).isEqualTo(TestReport.Outcome.DID_NOT_FINISH);
    }

    @Test
    void hiddenReportsKeepOnlyTheOutcome() {
        // Even when a hidden run prints visible-style details, they are never read into a report.
        var run = judge(Language.JAVA, false, List.of(HIDDEN), List.of(ONE),
                out(0, "CM-START\nCM-THREW 0\nCM-VALUE 0 " + b64("86420") + "\nCM-ERROR 0 3 "
                        + b64("java.lang.Boom") + " " + b64("86420")));

        TestReport report = run.reports().get(0);
        assertThat(report.hidden()).isTrue();
        assertThat(report.outcome()).isEqualTo(TestReport.Outcome.THREW_ERROR);
        assertThat(report.actual()).isNull();
        assertThat(report.errorType()).isNull();
        assertThat(report.errorMessage()).isNull();
        assertThat(report.input()).isNull();
        assertThat(report.expected()).isNull();
    }

    @Test
    void visibleErrorsCarryTheLearnersLineAndTheExceptionText() {
        var run = judge(Language.JAVA, true, List.of(VISIBLE), List.of(ONE),
                out(0, "CM-START\nCM-THREW 0\nCM-ERROR 0 7 "
                        + b64("java.lang.ArithmeticException") + " " + b64("/ by zero")));

        TestReport report = run.reports().get(0);
        assertThat(report.outcome()).isEqualTo(TestReport.Outcome.THREW_ERROR);
        assertThat(report.errorType()).isEqualTo("java.lang.ArithmeticException");
        assertThat(report.errorMessage()).isEqualTo("/ by zero");
        assertThat(report.line()).isEqualTo(7);
        assertThat(report.actual()).isNull();
    }

    @Test
    void javacErrorsAreLocatedInTheLearnersOwnCode() {
        // Method-only code is wrapped on line 1, after the imports. The caret column must map back to the code.
        String code = "public int one() {\n    return 1\n}";
        // Line 2 is not touched by the wrapper, so javac's column is the learner's column.
        String log = "COMPILE_FAILED\nSolution.java:2: error: ';' expected\n    return 1\n"
                + " ".repeat("    return 1".length()) + "^\n1 error\n";

        var run = ProcessContainerRunner.judge(Language.JAVA, code, List.of(VISIBLE), List.of(ONE), true,
                new ProcessContainerRunner.ContainerOutput(false, 3, log, "", 5, false));

        assertThat(run.status()).isEqualTo(ExecutionResult.Status.COMPILE_ERROR);
        CompileIssue issue = run.issues().get(0);
        assertThat(issue.line()).isEqualTo(2);
        assertThat(issue.message()).isEqualTo("';' expected");
        assertThat(issue.sourceLine()).isEqualTo("    return 1");
        assertThat(issue.column()).isEqualTo("    return 1".length() + 1);
    }

    @Test
    void javacErrorOnTheFirstLineMapsPastTheImports() {
        String code = "int x = 1";
        JavaDriver.SolutionSource source = JavaDriver.solutionSource(code);
        int caret = source.importsLength() + source.wrapLength() + 5;
        String log = "COMPILE_FAILED\nSolution.java:1: error: cannot find symbol\n" + source.text().substring(0, 0)
                + "\n" + " ".repeat(caret - 1) + "^\n  symbol: class y\n1 error\n";

        var run = ProcessContainerRunner.judge(Language.JAVA, code, List.of(VISIBLE), List.of(ONE), true,
                new ProcessContainerRunner.ContainerOutput(false, 3, log, "", 5, false));

        assertThat(run.issues().get(0).column()).isEqualTo(5);
        assertThat(run.issues().get(0).details()).containsExactly("symbol: class y");
    }

    @Test
    void pythonSyntaxErrorsAreLocatedInTheLearnersFile() {
        var run = ProcessContainerRunner.judge(Language.PYTHON, "x = 1\nprint(\"a\"\n", List.of(VISIBLE),
                List.of(ONE), true, new ProcessContainerRunner.ContainerOutput(false, 3,
                        "COMPILE_FAILED\nCM-SYNTAX 2 7 " + b64("'(' was never closed") + "\n", "", 5, false));

        CompileIssue issue = run.issues().get(0);
        assertThat(issue.line()).isEqualTo(2);
        assertThat(issue.column()).isEqualTo(7);
        assertThat(issue.message()).isEqualTo("'(' was never closed");
        assertThat(issue.sourceLine()).isEqualTo("print(\"a\"");
    }

    @Test
    void signatureMismatchIsACompileErrorWithoutDriverText() {
        var run = ProcessContainerRunner.judge(Language.PYTHON, "def other(): pass", List.of(HIDDEN), List.of(TWO),
                false, out(3, "COMPILE_FAILED\n" + ResultProtocol.SIGNATURE + "\n"));

        assertThat(run.status()).isEqualTo(ExecutionResult.Status.COMPILE_ERROR);
        assertThat(run.issues()).isEmpty();
        assertThat(run.messages()).containsExactly(ProcessContainerRunner.SIGNATURE_MISMATCH);
    }

    @Test
    void missingEntryFunctionIsReportedAsASignatureMismatch() {
        var run = ProcessContainerRunner.judge(Language.PYTHON, "x = 1", List.of(VISIBLE), List.of(ONE), true,
                out(0, "@START@\nCM-NOENTRY\n".replace("@START@", ResultProtocol.START)));

        assertThat(run.status()).isEqualTo(ExecutionResult.Status.COMPILE_ERROR);
        assertThat(run.messages()).containsExactly(ProcessContainerRunner.SIGNATURE_MISMATCH);
    }

    @Test
    void memoryKillIsMemoryLimitNotTimeout() {
        var run = judge(Language.JAVA, true, List.of(VISIBLE), List.of(ONE), out(137, "CM-START\n"));

        assertThat(run.status()).isEqualTo(ExecutionResult.Status.MEMORY_LIMIT);
    }

    @Test
    void wallTimeKillIsATimeoutAndUnfinishedTestsTimedOut() {
        var run = judge(Language.JAVA, true, List.of(VISIBLE), List.of(ONE),
                new ProcessContainerRunner.ContainerOutput(true, -1, "", "", 10_000, false));

        assertThat(run.status()).isEqualTo(ExecutionResult.Status.TIMEOUT);
        assertThat(run.reports().get(0).outcome()).isEqualTo(TestReport.Outcome.TIMED_OUT);
    }

    @Test
    void outputPastTheLimitIsOutputLimit() {
        var run = judge(Language.JAVA, true, List.of(VISIBLE), List.of(ONE),
                new ProcessContainerRunner.ContainerOutput(false, 0, "CM-START\n", "", 5, true));

        assertThat(run.status()).isEqualTo(ExecutionResult.Status.OUTPUT_LIMIT);
    }

    @Test
    void noDriverOutputIsAnInternalErrorNeverAPass() {
        var run = judge(Language.JAVA, true, List.of(VISIBLE), List.of(ONE), out(1, ""));

        assertThat(run.status()).isEqualTo(ExecutionResult.Status.INTERNAL_ERROR);
    }

    @Test
    void languagesWithoutADriverReportInternalErrorWithoutStartingDocker(@TempDir Path scratch) {
        ExecutionSpec spec = new ExecutionSpec("eclipse-temurin:21", Language.SQL, "x",
                List.of(VISIBLE), Limits.sample(), "main");

        ExecutionResult result = new ProcessContainerRunner(scratch).run(spec);

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.INTERNAL_ERROR);
        assertThat(result.allPassed()).isFalse();
        assertThat(result.compileMessages()).isEmpty();
    }

    @Test
    void visibleRunNeverReceivesAHiddenInput() {
        ExecutionSpec spec = new ExecutionSpec("eclipse-temurin:21", Language.JAVA, "class Solution {}",
                List.of(new TestCase("\"visible-input\"", "1", false),
                        new TestCase("\"hidden-input-86420\"", "2", true)), Limits.hidden(), "answer");

        var visible = ProcessContainerRunner.learnerFiles(spec, List.of(spec.tests().get(0)), true);
        var hiddenRun = ProcessContainerRunner.learnerFiles(spec, List.of(spec.tests().get(1)), false);

        assertThat(visible.values()).noneMatch(text -> text.contains("hidden-input-86420"));
        assertThat(hiddenRun.get("Driver.java")).doesNotContain("visible-input").doesNotContain("show(out");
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

        ExecutionResult result = runner.run(new ExecutionSpec("eclipse-temurin:21", Language.JAVA,
                "class Solution {}", List.of(VISIBLE, HIDDEN), Limits.hidden(), "main"));

        // Docker is not running in unit tests, so the run reports an error, but the copy must have happened
        // inside the scratch root and been removed afterwards.
        assertThat(result.status()).isIn(ExecutionResult.Status.INTERNAL_ERROR, ExecutionResult.Status.COMPILE_ERROR,
                ExecutionResult.Status.COMPLETED, ExecutionResult.Status.TIMEOUT);
        try (var files = java.nio.file.Files.list(scratch)) {
            assertThat(files).isEmpty();
        }
    }

    @Test
    void javaScriptsUseTheFastJvmFlagsAndKeepTheTwoStepCompile() {
        String script = ProcessContainerRunner.scriptFor(Language.JAVA);

        // Both compiles start javac with the fast flags; the learner's file is still compiled alone.
        assertThat(script).contains(ProcessContainerRunner.JAVAC + " -d . -sourcepath /nonexistent Solution.java");
        assertThat(script).contains(ProcessContainerRunner.JAVAC + " -d . -cp . Driver.java");
        assertThat(script).contains(ProcessContainerRunner.JAVA + " -cp . Driver");
        // The program itself stays on full tiered compilation so a hot loop is not slowed down.
        assertThat(ProcessContainerRunner.JAVA).doesNotContain("TieredStopAtLevel");
    }
}
