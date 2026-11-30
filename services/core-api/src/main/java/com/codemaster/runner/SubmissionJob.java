package com.codemaster.runner;

/**
 * A unit of work for the runner queue.
 *
 * @param submissionId id of the Submission row to update when the run finishes
 * @param spec         what to run
 */
public record SubmissionJob(long submissionId, ExecutionSpec spec) {}
