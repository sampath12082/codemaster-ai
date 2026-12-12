package com.codemaster.runner;

/**
 * The only abstraction over container execution. Implementations must enforce
 * {@link ExecutionSpec#limits()} and must not allow network access.
 *
 * The Docker-backed implementation is the only class that talks to the Docker Engine API.
 */
public interface ContainerRunner {

    /**
     * Runs the spec to completion or until its wall-time limit, then removes any container it created.
     * Blocks the calling thread.
     */
    ExecutionResult run(ExecutionSpec spec);

    /** Grades a Spring MockMvc submission; runners that cannot grade Spring report an internal error. */
    default ExecutionResult runSpring(SpringExecutionSpec spec) {
        return new ExecutionResult(ExecutionResult.Status.INTERNAL_ERROR, false, 0, spec.requests().size(),
                0, 0, "", "Spring grading is not available in this runner mode.", java.util.List.of());
    }

    /** Grades a SQL submission; runners that cannot grade SQL report an internal error, never a pass. */
    default ExecutionResult runSql(SqlExecutionSpec spec) {
        return new ExecutionResult(ExecutionResult.Status.INTERNAL_ERROR, false, 0, spec.tests().size(),
                0, 0, "", "SQL grading is not available in this runner mode.", java.util.List.of());
    }

    /**
     * Runs only the visible tests of the spec, for the "run sample tests" action. Hidden tests are neither
     * run nor reported. Runners that cannot do this report an internal error, never a pass.
     */
    default ExecutionResult runSamples(ExecutionSpec spec) {
        return new ExecutionResult(ExecutionResult.Status.INTERNAL_ERROR, false, 0, spec.tests().size(),
                0, 0, "", "Sample runs are not available in this runner mode.", java.util.List.of());
    }

    /**
     * Runs the learner's code once on the learner's own input, for "custom input". The container holds no
     * expected values and no hidden inputs, and nothing is recorded. The spec's only test has the learner's input.
     */
    default ExecutionResult runCustom(ExecutionSpec spec) {
        return new ExecutionResult(ExecutionResult.Status.INTERNAL_ERROR, false, 0, 1, 0, 0, "",
                "Custom runs are not available in this runner mode.", java.util.List.of());
    }
}
