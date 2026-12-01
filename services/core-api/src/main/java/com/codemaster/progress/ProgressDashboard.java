package com.codemaster.progress;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.Map;
import java.util.Set;

/**
 * Read model for the progress dashboard (design section 9A.5): per-skill summaries, streaks,
 * daily counts for the heat map, and completion per question. Built from events on every read, so it stays correct
 * when the formulas change.
 */
public record ProgressDashboard(
        Map<String, ProgressSummarizer.SkillSummary> skills,
        int currentStreak,
        int longestStreak,
        Map<LocalDate, Long> dailyCounts,
        Map<String, QuestionProgress> questions) {

    private static final ProgressSummarizer SUMMARIZER = new ProgressSummarizer();
    private static final ActivityCalculator ACTIVITY = new ActivityCalculator();

    public static ProgressDashboard build(Collection<ProgressEvent> events, Instant now, ZoneId zone) {
        Map<LocalDate, Long> counts = ACTIVITY.dailyCounts(events, zone);
        Set<LocalDate> activeDays = counts.keySet();
        LocalDate today = now.atZone(zone).toLocalDate();
        return new ProgressDashboard(
                SUMMARIZER.summarize(events, now),
                ACTIVITY.currentStreak(activeDays, today),
                ACTIVITY.longestStreak(activeDays),
                counts,
                QuestionProgress.from(events));
    }
}
