package com.codemaster.progress;

import java.time.Clock;
import java.time.ZoneId;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Builds the progress dashboard for one learner from their stored ProgressEvents. */
@Service
public class ProgressService {

    private final ProgressEventRepository repository;
    private final Clock clock;

    public ProgressService(ProgressEventRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public ProgressDashboard dashboardFor(String userId, ZoneId zone) {
        List<ProgressEvent> events = repository.findByUserIdOrderByOccurredAtAsc(userId).stream()
                .map(ProgressEventEntity::toEvent)
                .toList();
        return ProgressDashboard.build(events, clock.instant(), zone);
    }
}
