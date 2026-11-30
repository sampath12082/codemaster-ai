package com.codemaster.runner;

/**
 * In-process, bounded queue for submissions (design section 4.3).
 * Jobs are lost on restart; that is accepted for local use.
 */
public interface JobQueue {

    /**
     * Adds a job without blocking.
     *
     * @return false when the queue is full; the caller should return 503 to the learner
     */
    boolean offer(SubmissionJob job);

    /** Blocks until a job is available. */
    SubmissionJob take() throws InterruptedException;

    int size();
}
