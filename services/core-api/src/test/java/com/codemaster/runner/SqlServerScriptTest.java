package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class SqlServerScriptTest {

    @Test
    void waitsForTheServerThenRunsSetupBeforeTheLearnersQuery() {
        String script = SqlServerScript.script();

        assertThat(script).contains("until /opt/mssql-tools18/bin/sqlcmd");
        assertThat(script).contains(SqlServerScript.NOT_READY);
        assertThat(script.indexOf("-i " + SqlServerScript.SETUP_FILE))
                .isLessThan(script.indexOf("-i " + SqlServerScript.SOLUTION_FILE));
        assertThat(script).contains(SqlServerScript.SETUP_FAILED);
    }

    @Test
    void passwordComesFromTheEnvironmentNotTheScript() {
        assertThat(SqlServerScript.script()).contains("$MSSQL_SA_PASSWORD").doesNotContainPattern("-P \"[^$]");
    }
}
