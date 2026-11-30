package com.codemaster.runner;

import java.util.List;

/**
 * Outcome of one run. Compile and timeout are reported separately so the UI can explain them.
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
        List<String> compileMessages) {

    public enum Status {
        COMPLETED,
        COMPILE_ERROR,
        TIMEOUT,
        INTERNAL_ERROR
    }

    public ExecutionResult {
        compileMessages = compileMessages == null ? List.of() : List.copyOf(compileMessages);
    }

    public boolean allPassed() {
        return status == Status.COMPLETED && failed == 0 && passed > 0;
    }
}
