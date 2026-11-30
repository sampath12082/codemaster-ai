package com.codemaster.progress;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.junit.jupiter.api.Test;

class ProgressDashboardTest {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    // 00:30 IST on 30 Nov 2026 is 19:00 UTC on 29 Nov.
    private static final Instant NOW = Instant.parse("2026-11-29T19:00:00Z");

    @Test
    void buildsSkillsStreaksAndCountsFromTheSameEvents() {
        var events = List.of(
                new ProgressEvent("u1", EventType.SUBMISSION_PASSED, "q1", "java", null, Difficulty.EASY, null,
                        NOW.minusSeconds(3600)),
                new ProgressEvent("u1", EventType.TIME_TICK, null, null, null, null, 30L,
                        NOW.minusSeconds(86_400L)),
                new ProgressEvent("u1", EventType.TIME_TICK, null, null, null, null, 30L,
                        NOW.minusSeconds(2 * 86_400L)));

        ProgressDashboard dashboard = ProgressDashboard.build(events, NOW, IST);

        assertThat(dashboard.skills()).containsOnlyKeys("java");
        assertThat(dashboard.skills().get("java").score()).hasValue(1.0);
        // In India time: 29 Nov has two events, 28 Nov has one, and 30 Nov (today) has none yet.
        // The streak still counts from yesterday.
        assertThat(dashboard.currentStreak()).isEqualTo(2);
        assertThat(dashboard.longestStreak()).isEqualTo(2);
        assertThat(dashboard.dailyCounts())
                .containsEntry(LocalDate.of(2026, 11, 29), 2L)
                .containsEntry(LocalDate.of(2026, 11, 28), 1L)
                .doesNotContainKey(LocalDate.of(2026, 11, 30));
    }

    @Test
    void emptyHistoryGivesEmptyDashboard() {
        ProgressDashboard dashboard = ProgressDashboard.build(List.of(), NOW, IST);

        assertThat(dashboard.skills()).isEmpty();
        assertThat(dashboard.currentStreak()).isZero();
        assertThat(dashboard.longestStreak()).isZero();
        assertThat(dashboard.dailyCounts()).isEmpty();
    }
}
