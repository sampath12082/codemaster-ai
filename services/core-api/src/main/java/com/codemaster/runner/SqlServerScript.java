package com.codemaster.runner;

/**
 * The shell script that runs inside the SQL Server container: wait until the server answers, run the
 * question's setup, then run the learner's query. Errors in the learner's query come back as a
 * non-zero exit from sqlcmd, which the runner reports as an error rather than as a failed test.
 */
final class SqlServerScript {

    static final String SETUP_FILE = "setup.sql";
    static final String SOLUTION_FILE = "solution.sql";
    static final int READY_ATTEMPTS = 60;
    static final String NOT_READY = "SQL_NOT_READY";
    static final String SETUP_FAILED = "SETUP_FAILED";

    private static final String SQLCMD = "/opt/mssql-tools18/bin/sqlcmd -S localhost -U sa -P \"$MSSQL_SA_PASSWORD\" -C";

    private SqlServerScript() {
    }

    static String script() {
        return "i=0; until " + SQLCMD + " -Q \"SELECT 1\" >/dev/null 2>&1; do "
                + "i=$((i+1)); [ $i -ge " + READY_ATTEMPTS + " ] && { echo " + NOT_READY + "; exit 4; }; sleep 1; done; "
                + "cd " + DockerCommand.WORK_MOUNT + " && "
                + "cp " + DockerCommand.INPUT_MOUNT + "/* " + DockerCommand.WORK_MOUNT + "/ && "
                + SQLCMD + " -b -i " + SETUP_FILE + " > setup.log 2>&1 || { echo " + SETUP_FAILED + "; cat setup.log; exit 3; } && "
                + SQLCMD + " -b -s \"|\" -W -h -1 -i " + SOLUTION_FILE;
    }
}
