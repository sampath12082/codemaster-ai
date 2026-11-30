package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.util.List;

import org.junit.jupiter.api.Test;

class BoundedJobQueueTest {

    private static SubmissionJob job(long id) {
        ExecutionSpec spec = new ExecutionSpec(
                "eclipse-temurin:21",
                Language.JAVA,
                "class Solution {}",
                List.of(new TestCase("1", "1", false)),
                Limits.sample(),
                "main");
        return new SubmissionJob(id, spec);
    }

    @Test
    void offerRejectsWhenFull() {
        BoundedJobQueue queue = new BoundedJobQueue(2);

        assertThat(queue.offer(job(1))).isTrue();
        assertThat(queue.offer(job(2))).isTrue();
        assertThat(queue.offer(job(3))).isFalse();
        assertThat(queue.size()).isEqualTo(2);
    }

    @Test
    void takeReturnsJobsInFifoOrder() throws InterruptedException {
        BoundedJobQueue queue = new BoundedJobQueue(5);
        queue.offer(job(10));
        queue.offer(job(11));

        assertThat(queue.take().submissionId()).isEqualTo(10);
        assertThat(queue.take().submissionId()).isEqualTo(11);
    }

    @Test
    void rejectsNonPositiveCapacity() {
        assertThatThrownBy(() -> new BoundedJobQueue(0))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void limitsRejectNonPositiveValues() {
        assertThatThrownBy(() -> new Limits(0, 1.0, Duration.ofSeconds(1), 1, 1))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
