package com.codemaster.progress;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class ActivityCalculatorTest {

    private final ActivityCalculator calculator = new ActivityCalculator();
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 30);

    private static ProgressEvent tick(Instant at) {
        return new ProgressEvent("u1", EventType.TIME_TICK, null, null, null, null, 30L, at);
    }

    @Test
    void dailyCountsUseTheLearnersLocalDay() {
        // 23:30 UTC on 29 Nov is already 30 Nov in India (UTC+05:30) and 29 Nov in UTC.
        var events = List.of(
                tick(Instant.parse("2026-11-29T23:30:00Z")),
                tick(Instant.parse("2026-11-30T03:00:00Z")));

        assertThat(calculator.dailyCounts(events, ZoneId.of("Asia/Kolkata")))
                .containsEntry(LocalDate.of(2026, 11, 30), 2L)
                .doesNotContainKey(LocalDate.of(2026, 11, 29));
        assertThat(calculator.dailyCounts(events, ZoneId.of("UTC")))
                .containsEntry(LocalDate.of(2026, 11, 29), 1L)
                .containsEntry(LocalDate.of(2026, 11, 30), 1L);
    }

    @Test
    void currentStreakCountsBackFromToday() {
        Set<LocalDate> days = Set.of(TODAY, TODAY.minusDays(1), TODAY.minusDays(2), TODAY.minusDays(4));
        assertThat(calculator.currentStreak(days, TODAY)).isEqualTo(3);
    }

    @Test
    void streakStillCountsWhenTodayHasNoActivityYet() {
        Set<LocalDate> days = Set.of(TODAY.minusDays(1), TODAY.minusDays(2));
        assertThat(calculator.currentStreak(days, TODAY)).isEqualTo(2);
    }

    @Test
    void streakIsZeroAfterAMissedDay() {
        Set<LocalDate> days = Set.of(TODAY.minusDays(2), TODAY.minusDays(3));
        assertThat(calculator.currentStreak(days, TODAY)).isZero();
    }

    @Test
    void longestStreakFindsTheBestRun() {
        Set<LocalDate> days = Set.of(
                TODAY.minusDays(10), TODAY.minusDays(9), TODAY.minusDays(8),
                TODAY.minusDays(1), TODAY);
        assertThat(calculator.longestStreak(days)).isEqualTo(3);
        assertThat(calculator.longestStreak(Set.of())).isZero();
    }
}
