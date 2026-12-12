package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import com.codemaster.catalog.Grading;
import com.codemaster.catalog.QuestionCatalog;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

/** Grades the SQL content in real containers. Needs Docker and the SQL Server image. */
@EnabledIfEnvironmentVariable(named = "CM_DOCKER_TESTS", matches = "1")
class DockerSqlRunnerIT {

    private static final String IMAGE = "mcr.microsoft.com/mssql/server:2022-latest";

    private final QuestionCatalog catalog = QuestionCatalog.fromDirectory(Path.of("../../content/sql-server"), false);
    private final ProcessContainerRunner runner = new ProcessContainerRunner();

    private ExecutionResult grade(String id, String code) {
        Grading grading = catalog.grading(id).orElseThrow();
        return runner.runSql(new SqlExecutionSpec(IMAGE, code != null ? code : grading.referenceSolution(),
                grading.setup(), grading.sqlTests(), Limits.sql()));
    }

    @Test
    void theReferenceSolutionsPass() {
        for (String id : new String[] {"sql-001-filter-and-order", "sql-002-join-and-aggregate"}) {
            ExecutionResult result = grade(id, null);
            assertThat(result.allPassed()).as("%s: %s %s", id, result.status(), result.stderr()).isTrue();
        }
    }

    @Test
    void aWrongAnswerFails() {
        ExecutionResult result = grade("sql-001-filter-and-order", "SELECT title FROM questions ORDER BY id;");
        assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPLETED);
        assertThat(result.failed()).isEqualTo(1);
    }

    @Test
    void aBadQueryReportsTheServersMessage() {
        ExecutionResult result = grade("sql-001-filter-and-order", "SELECT nothing FROM questions;");
        assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPILE_ERROR);
        assertThat(String.join(" ", result.compileMessages())).contains("nothing");
    }

    @Test
    void theLearnerCannotAdministerTheServer() {
        ExecutionResult result = grade("sql-001-filter-and-order",
                "SELECT IS_SRVROLEMEMBER('sysadmin');");
        assertThat(result.testReports().get(0).actual()).isEqualTo("0");
        assertThat(grade("sql-001-filter-and-order", "EXEC sp_configure 'show advanced options', 1; RECONFIGURE;")
                .status()).isEqualTo(ExecutionResult.Status.COMPILE_ERROR);
    }

    @Test
    void sqlcmdShellEscapesAndVariablesDoNothing() {
        ExecutionResult shell = grade("sql-001-filter-and-order", ":!! echo leaked\n");
        assertThat(shell.status()).isEqualTo(ExecutionResult.Status.COMPILE_ERROR);
        assertThat(String.join(" ", shell.compileMessages())).doesNotContain("leaked\n");
        ExecutionResult variable = grade("sql-001-filter-and-order", "SELECT '$(SQLCMDPASSWORD)';");
        assertThat(variable.testReports().get(0).actual()).isEqualTo("$(SQLCMDPASSWORD)");
    }

    @Test
    void anEndlessQueryIsStopped() {
        ExecutionResult result = grade("sql-001-filter-and-order", "WHILE 1 = 1 WAITFOR DELAY '00:00:01';");
        assertThat(result.allPassed()).isFalse();
        assertThat(result.status()).isNotEqualTo(ExecutionResult.Status.INTERNAL_ERROR);
    }

    @Test
    void nonAsciiTextSurvives() {
        ExecutionResult result = grade("sql-001-filter-and-order", "SELECT N'Zoë – 東京';");
        assertThat(result.testReports().get(0).actual()).isEqualTo("Zoë – 東京");
    }
}
