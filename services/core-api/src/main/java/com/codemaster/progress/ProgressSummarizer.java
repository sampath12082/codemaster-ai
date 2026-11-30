package com.codemaster.progress;

import java.time.Instant;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.stream.Collectors;

/**
 * Turns ProgressEvents into per-skill results: score, weak-area flag, and attempt count.
 * Only SUBMISSION_PASSED and SUBMISSION_FAILED count as attempts; other events are ignored
 * here and used by the activity calculations instead.
 */
public final class ProgressSummarizer {

    /** Summary for one skill. {@code score} is empty when the skill has no graded attempts. */
    public record SkillSummary(String skillId, Optional<Double> score, boolean weak, int attempts) {
    }

    private final SkillScoreCalculator scores = new SkillScoreCalculator();
    private final WeakAreaDetector weakAreas = new WeakAreaDetector();

    public Map<String, SkillSummary> summarize(Collection<ProgressEvent> events, Instant now) {
        Map<String, List<Attempt>> bySkill = events.stream()
                .filter(e -> e.type() == EventType.SUBMISSION_PASSED || e.type() == EventType.SUBMISSION_FAILED)
                .map(ProgressSummarizer::toAttempt)
                .collect(Collectors.groupingBy(Attempt::skillId, TreeMap::new, Collectors.toList()));

        Map<String, SkillSummary> summaries = new TreeMap<>();
        for (Map.Entry<String, List<Attempt>> entry : bySkill.entrySet()) {
            List<Attempt> attempts = entry.getValue();
            summaries.put(entry.getKey(), new SkillSummary(
                    entry.getKey(),
                    scores.score(attempts, now),
                    weakAreas.isWeak(attempts, now),
                    attempts.size()));
        }
        return summaries;
    }

    private static Attempt toAttempt(ProgressEvent event) {
        return new Attempt(
                event.questionId(),
                event.skillId(),
                event.difficulty(),
                event.type() == EventType.SUBMISSION_PASSED,
                event.occurredAt());
    }
}
