package com.codemaster.runner;

import java.util.List;

/**
 * Outcome of one run. Compile, timeout, memory and output limits are reported separately so the UI can
 * explain each one. {@code testReports} holds the per-test facts, which are filled in for visible tests only;
 * a hidden report carries nothing but its outcome.
 */
public record ExecutionResult(
        Status status,
        boolean compiled,
        int passed,
        int failed,
        long runtimeMs,
        long memoryKb,
        String stdout,
        String stderr,
        List<String> compileMessages,
        List<CompileIssue> compileIssues,
        List<TestReport> testReports) {

    public enum Status {
        COMPLETED,
        COMPILE_ERROR,
        TIMEOUT,
        MEMORY_LIMIT,
        OUTPUT_LIMIT,
        INTERNAL_ERROR
    }

    public ExecutionResult {
        compileMessages = compileMessages == null ? List.of() : List.copyOf(compileMessages);
        compileIssues = compileIssues == null ? List.of() : List.copyOf(compileIssues);
        testReports = testReports == null ? List.of() : List.copyOf(testReports);
    }

    /** Result without structured diagnostics or per-test reports. */
    public ExecutionResult(Status status, boolean compiled, int passed, int failed, long runtimeMs, long memoryKb,
            String stdout, String stderr, List<String> compileMessages) {
        this(status, compiled, passed, failed, runtimeMs, memoryKb, stdout, stderr, compileMessages, List.of(),
                List.of());
    }

    public boolean allPassed() {
        return status == Status.COMPLETED && failed == 0 && passed > 0;
    }
}
