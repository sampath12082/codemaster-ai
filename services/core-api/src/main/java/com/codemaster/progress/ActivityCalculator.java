package com.codemaster.progress;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

/**
 * Daily activity, streaks and the heat-map counts (design section 9A.5 and the DailyActivity table).
 * Days are local days in the learner's time zone, so a late-night session counts for that day.
 */
public final class ActivityCalculator {

    /** Count of ProgressEvents per local day, for the heat map. Days without events are absent. */
    public Map<LocalDate, Long> dailyCounts(Collection<ProgressEvent> events, ZoneId zone) {
        return events.stream().collect(Collectors.groupingBy(
                e -> e.occurredAt().atZone(zone).toLocalDate(),
                Collectors.counting()));
    }

    /**
     * Consecutive active days ending today. If today has no activity yet, the streak may still
     * end yesterday, so a learner is not penalised for the early part of the day.
     */
    public int currentStreak(Set<LocalDate> activeDays, LocalDate today) {
        LocalDate day = activeDays.contains(today) ? today : today.minusDays(1);
        int streak = 0;
        while (activeDays.contains(day)) {
            streak++;
            day = day.minusDays(1);
        }
        return streak;
    }

    /** Longest run of consecutive active days in the given set. */
    public int longestStreak(Set<LocalDate> activeDays) {
        int best = 0;
        int run = 0;
        LocalDate previous = null;
        for (LocalDate day : new TreeSet<>(activeDays)) {
            run = (previous != null && previous.plusDays(1).equals(day)) ? run + 1 : 1;
            best = Math.max(best, run);
            previous = day;
        }
        return best;
    }
}
