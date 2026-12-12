package com.codemaster.runner;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

/** Judges one SQL run from the container's exit code and output. Pure, so it is tested without Docker. */
final class SqlJudge {

    /** How many returned rows are shown back to the learner. */
    static final int MAX_SHOWN_ROWS = 50;

    private SqlJudge() {
    }

    static ExecutionResult judge(SqlExecutionSpec spec, boolean timedOut, boolean overflow, int exitCode,
            String stdout, long runtimeMs) {
        int total = spec.tests().size();
        if (overflow) {
            return stopped(ExecutionResult.Status.OUTPUT_LIMIT, total, runtimeMs);
        }
        if (timedOut) {
            return stopped(ExecutionResult.Status.TIMEOUT, total, runtimeMs);
        }
        if (exitCode == 137) {
            return stopped(ExecutionResult.Status.MEMORY_LIMIT, total, runtimeMs);
        }
        int marker = stdout.indexOf(SqlServerScript.ROWS_MARKER);
        if (marker < 0 || (exitCode != 0 && exitCode != SqlServerScript.QUERY_FAILED_EXIT)) {
            // The server did not start or the question's setup failed: nothing about the learner's query.
            return new ExecutionResult(ExecutionResult.Status.INTERNAL_ERROR, false, 0, total, runtimeMs, 0, "",
                    "the SQL grader did not reach the query (exit " + exitCode + ")", List.of());
        }
        String output = stdout.substring(marker + SqlServerScript.ROWS_MARKER.length());
        if (exitCode == SqlServerScript.QUERY_FAILED_EXIT) {
            List<String> messages = Arrays.stream(output.split("\\R"))
                    .map(line -> line.replaceFirst("Server [^,]+, ", "").strip())
                    .filter(line -> !line.isEmpty())
                    .limit(20)
                    .toList();
            return new ExecutionResult(ExecutionResult.Status.COMPILE_ERROR, false, 0, total, runtimeMs, 0, "", "",
                    messages.isEmpty() ? List.of("SQL Server rejected your query.") : messages);
        }
        List<List<String>> actual = SqlResultComparer.parse(output);
        List<TestReport> reports = new ArrayList<>();
        int passed = 0;
        int visibleNumber = 0;
        int hiddenNumber = 0;
        for (SqlTest test : spec.tests()) {
            boolean ok = SqlResultComparer.matches(test.rows(), actual, test.ordered());
            TestReport.Outcome outcome = ok ? TestReport.Outcome.PASSED : TestReport.Outcome.WRONG_ANSWER;
            if (ok) {
                passed++;
            }
            reports.add(test.hidden() ? TestReport.hidden(++hiddenNumber, outcome)
                    : TestReport.visible(++visibleNumber, outcome,
                            test.ordered() ? "rows in this order" : "rows in any order",
                            show(test.rows()), show(actual), null, null, 0));
        }
        return new ExecutionResult(ExecutionResult.Status.COMPLETED, true, passed, total - passed, runtimeMs, 0, "",
                "", List.of(), List.of(), reports);
    }

    /** One row per line, cells separated by " | ". */
    static String show(List<List<String>> rows) {
        if (rows.isEmpty()) {
            return "(no rows)";
        }
        String text = rows.stream().limit(MAX_SHOWN_ROWS)
                .map(row -> String.join(" | ", row))
                .collect(Collectors.joining("\n"));
        return rows.size() > MAX_SHOWN_ROWS ? text + "\n… " + (rows.size() - MAX_SHOWN_ROWS) + " more rows" : text;
    }

    private static ExecutionResult stopped(ExecutionResult.Status status, int total, long runtimeMs) {
        return new ExecutionResult(status, true, 0, total, runtimeMs, 0, "", "", List.of());
    }
}
