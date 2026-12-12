package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class SqlJudgeTest {

    private static final List<List<String>> ROWS = List.of(List.of("Alice", "2"), List.of("Bob", "0"));

    private static SqlExecutionSpec spec(boolean ordered) {
        return new SqlExecutionSpec("image", "SELECT 1", "CREATE TABLE t (i INT);",
                List.of(new SqlTest(ROWS, ordered, false)), Limits.sql());
    }

    private static ExecutionResult judge(boolean ordered, int exitCode, String stdout) {
        return SqlJudge.judge(spec(ordered), false, false, exitCode, stdout, 10);
    }

    @Test
    void passesWhenTheRowsMatch() {
        ExecutionResult result = judge(true, 0, "CM_ROWS\nAlice|2\nBob|0\n\n(2 rows affected)\n");
        assertThat(result.allPassed()).isTrue();
        assertThat(result.testReports().get(0).actual()).isEqualTo("Alice | 2\nBob | 0");
    }

    @Test
    void rowOrderCountsOnlyWhenTheTestSaysSo() {
        String reversed = "CM_ROWS\nBob|0\nAlice|2\n";
        assertThat(judge(true, 0, reversed).allPassed()).isFalse();
        assertThat(judge(false, 0, reversed).allPassed()).isTrue();
    }

    @Test
    void ignoresWhatWasPrintedBeforeTheQueryRan() {
        assertThat(judge(true, 0, "Alice|2\nBob|0\nCM_ROWS\n").allPassed()).isFalse();
    }

    @Test
    void aRejectedQueryReportsTheServerMessageWithoutTheHostName() {
        ExecutionResult result = judge(true, SqlServerScript.QUERY_FAILED_EXIT,
                "CM_ROWS\nMsg 207, Level 16, State 1, Server a1b2c3, Line 1\nInvalid column name 'x'.\n");
        assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPILE_ERROR);
        assertThat(result.compileMessages())
                .containsExactly("Msg 207, Level 16, State 1, Line 1", "Invalid column name 'x'.");
    }

    @Test
    void aServerOrSetupFailureIsNotTheLearnersFault() {
        assertThat(judge(true, 4, SqlServerScript.NOT_READY).status())
                .isEqualTo(ExecutionResult.Status.INTERNAL_ERROR);
        assertThat(judge(true, 3, SqlServerScript.SETUP_FAILED).status())
                .isEqualTo(ExecutionResult.Status.INTERNAL_ERROR);
    }

    @Test
    void reportsLimitsSeparately() {
        assertThat(SqlJudge.judge(spec(true), true, false, -1, "", 1).status())
                .isEqualTo(ExecutionResult.Status.TIMEOUT);
        assertThat(SqlJudge.judge(spec(true), false, true, 0, "", 1).status())
                .isEqualTo(ExecutionResult.Status.OUTPUT_LIMIT);
        assertThat(judge(true, 137, "").status()).isEqualTo(ExecutionResult.Status.MEMORY_LIMIT);
    }

    @Test
    void theLearnerRunsAsARestrictedLoginWithoutTheAdministratorPassword() {
        String script = SqlServerScript.script();
        String learner = script.substring(script.indexOf("env -i "));
        assertThat(learner).contains("-U learner", "-X1", " -x ").doesNotContain("MSSQL_SA_PASSWORD", "-U sa");
    }

    @Test
    void theSandboxKeepsItsIsolationAndKeepsThePasswordOffTheCommandLine() {
        List<String> command = DockerCommand.buildSql("n", "image", java.nio.file.Path.of("."), Limits.sql());
        assertThat(command).containsSequence("--network", "none");
        assertThat(command).containsSequence("--cap-drop", "ALL", "--cap-add", "NET_BIND_SERVICE");
        assertThat(command).containsSequence("--security-opt", "no-new-privileges", "--read-only");
        assertThat(command).contains("MSSQL_PID=Express");
        assertThat(command).containsSequence("-e", "MSSQL_SA_PASSWORD");
        assertThat(command).noneMatch(a -> a.startsWith("MSSQL_SA_PASSWORD="));
    }
}
