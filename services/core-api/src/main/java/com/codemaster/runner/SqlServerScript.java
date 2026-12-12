package com.codemaster.runner;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;

/**
 * The shell script that runs inside the SQL Server container. It lives in a resource file so that the content
 * validator runs the very same script.
 */
final class SqlServerScript {

    static final String SCRIPT_FILE = "run.sh";
    static final String SETUP_FILE = "setup.sql";
    static final String SOLUTION_FILE = "solution.sql";
    static final String NOT_READY = "SQL_NOT_READY";
    static final String SETUP_FAILED = "SETUP_FAILED";
    /** Printed before the learner's output, so that nothing printed earlier is read as a result row. */
    static final String ROWS_MARKER = "CM_ROWS\n";
    static final int QUERY_FAILED_EXIT = 5;

    private static final String SCRIPT = load();

    private SqlServerScript() {
    }

    static String script() {
        return SCRIPT;
    }

    private static String load() {
        try (InputStream in = SqlServerScript.class.getResourceAsStream("/sql/" + SCRIPT_FILE)) {
            if (in == null) {
                throw new IllegalStateException("the SQL grader script is missing from the build");
            }
            // A Windows checkout may hold CRLF line endings, which sh cannot run.
            return new String(in.readAllBytes(), StandardCharsets.UTF_8).replace("\r\n", "\n");
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
