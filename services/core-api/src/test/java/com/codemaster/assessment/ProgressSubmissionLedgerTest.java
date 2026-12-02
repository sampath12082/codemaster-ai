package com.codemaster.assessment;

import static org.assertj.core.api.Assertions.assertThat;

import com.codemaster.progress.EventType;
import com.codemaster.progress.ProgressEventRepository;
import java.lang.reflect.Proxy;
import java.util.Map;
import org.junit.jupiter.api.Test;

class ProgressSubmissionLedgerTest {

    /** A repository that answers the count query from a map of event type to count, for one learner and question. */
    private static ProgressEventRepository repository(Map<EventType, Long> counts) {
        return (ProgressEventRepository) Proxy.newProxyInstance(
                ProgressEventRepository.class.getClassLoader(),
                new Class<?>[] {ProgressEventRepository.class},
                (proxy, method, args) -> {
                    if (method.getName().equals("countByUserIdAndQuestionIdAndEventType")) {
                        return counts.getOrDefault((EventType) args[2], 0L);
                    }
                    throw new UnsupportedOperationException(method.getName());
                });
    }

    @Test
    void a_failed_submission_is_a_submission_but_not_a_pass() {
        ProgressSubmissionLedger ledger = new ProgressSubmissionLedger(
                repository(Map.of(EventType.SUBMISSION_FAILED, 2L)));

        assertThat(ledger.hasSubmitted("alice", "q")).isTrue();
        assertThat(ledger.hasPassed("alice", "q")).isFalse();
    }

    @Test
    void a_passed_submission_counts_as_both() {
        ProgressSubmissionLedger ledger = new ProgressSubmissionLedger(
                repository(Map.of(EventType.SUBMISSION_PASSED, 1L)));

        assertThat(ledger.hasPassed("alice", "q")).isTrue();
        assertThat(ledger.hasSubmitted("alice", "q")).isTrue();
    }

    @Test
    void no_events_means_neither() {
        ProgressSubmissionLedger ledger = new ProgressSubmissionLedger(repository(Map.of()));

        assertThat(ledger.hasSubmitted("alice", "q")).isFalse();
        assertThat(ledger.hasPassed("alice", "q")).isFalse();
    }
}
