package com.codemaster.progress;

/**
 * Writes ProgressEvents. Callers invoke it inside the same transaction as the attempt update
 * (design section 10B), so an event is stored if and only if the attempt is stored.
 */
public interface ProgressRecorder {

    void record(ProgressEvent event);
}
