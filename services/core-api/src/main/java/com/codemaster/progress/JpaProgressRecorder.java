package com.codemaster.progress;

import org.springframework.stereotype.Component;

/**
 * Stores ProgressEvents in the progress_event table. Runs inside the caller's transaction,
 * so the event is committed together with the attempt update.
 */
@Component
public class JpaProgressRecorder implements ProgressRecorder {

    private final ProgressEventRepository repository;

    public JpaProgressRecorder(ProgressEventRepository repository) {
        this.repository = repository;
    }

    @Override
    public void record(ProgressEvent event) {
        repository.save(ProgressEventEntity.from(event));
    }
}
