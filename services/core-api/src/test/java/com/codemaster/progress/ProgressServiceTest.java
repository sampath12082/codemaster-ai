package com.codemaster.progress;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import com.codemaster.H2MigrationConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:progress-service;MODE=MSSQLServer",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=validate"
})
@Import({H2MigrationConfig.class, ProgressService.class, ProgressServiceTest.FixedClock.class, JpaProgressRecorder.class})
class ProgressServiceTest {

    static final Instant NOW = Instant.parse("2026-11-30T04:00:00Z");

    @TestConfiguration
    static class FixedClock {
        @Bean
        Clock clock() {
            return Clock.fixed(NOW, ZoneId.of("UTC"));
        }
    }

    @Autowired
    private ProgressService service;

    @Autowired
    private JpaProgressRecorder recorder;

    @Test
    void dashboardOnlyContainsTheRequestedLearnersEvents() {
        recorder.record(new ProgressEvent("alice", EventType.SUBMISSION_PASSED,
                "java-002-palindrome", "java", null, Difficulty.EASY, null, NOW.minusSeconds(60)));
        recorder.record(new ProgressEvent("bob", EventType.SUBMISSION_FAILED,
                "java-002-palindrome", "java", null, Difficulty.EASY, null, NOW.minusSeconds(60)));

        ProgressDashboard alice = service.dashboardFor("alice", ZoneId.of("UTC"));

        assertThat(alice.skills().get("java").score()).hasValue(1.0);
        assertThat(alice.skills().get("java").attempts()).isEqualTo(1);
    }

    @Test
    void unknownLearnerGetsAnEmptyDashboard() {
        ProgressDashboard nobody = service.dashboardFor("nobody", ZoneId.of("UTC"));

        assertThat(nobody.skills()).isEmpty();
        assertThat(nobody.currentStreak()).isZero();
    }
}
