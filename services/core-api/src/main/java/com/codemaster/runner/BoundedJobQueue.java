package com.codemaster.runner;

import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class BoundedJobQueue implements JobQueue {

    private final BlockingQueue<SubmissionJob> queue;

    public BoundedJobQueue(@Value("${codemaster.runner.queue-capacity:50}") int capacity) {
        if (capacity <= 0) {
            throw new IllegalArgumentException("queue-capacity must be positive");
        }
        this.queue = new ArrayBlockingQueue<>(capacity);
    }

    @Override
    public boolean offer(SubmissionJob job) {
        return queue.offer(job);
    }

    @Override
    public SubmissionJob take() throws InterruptedException {
        return queue.take();
    }

    @Override
    public int size() {
        return queue.size();
    }
}
