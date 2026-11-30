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
}
