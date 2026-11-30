package com.codemaster.runner;

import org.springframework.stereotype.Component;

/**
 * Placeholder runner used until the Docker-backed runner is built. It never executes learner code,
 * so it reports every run as an internal error instead of pretending the code passed.
 */
@Component
public class StubContainerRunner implements ContainerRunner {

    @Override
    public ExecutionResult run(ExecutionSpec spec) {
        return new ExecutionResult(
                ExecutionResult.Status.INTERNAL_ERROR,
                false,
                0,
                spec.tests().size(),
                0,
                0,
                "",
                "Docker runner is not configured. Learner code was not executed.",
                null);
    }
}
