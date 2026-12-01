package com.codemaster.progress;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import com.codemaster.H2MigrationConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;

/**
 * Runs the real Flyway migrations against H2 in SQL Server compatibility mode, then checks that
 * the JPA mapping validates and that events are stored as written.
 */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:progress;MODE=MSSQLServer",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=validate"
})
@Import({H2MigrationConfig.class, JpaProgressRecorder.class})
class JpaProgressRecorderTest {

    private static final Instant NOW = Instant.parse("2026-11-30T04:00:00Z");

    @Autowired
    private JpaProgressRecorder recorder;

    @Autowired
    private ProgressEventRepository repository;

    @Test
    void storesSubmissionEventWithAllFields() {
        recorder.record(new ProgressEvent("user-1", EventType.SUBMISSION_PASSED,
                "java-002-palindrome", "java", null, Difficulty.EASY, null, NOW));

        List<ProgressEventEntity> rows = repository.findAll();
        assertThat(rows).hasSize(1);
        ProgressEventEntity row = rows.get(0);
        assertThat(row.getId()).isNotNull();
        assertThat(row.getUserId()).isEqualTo("user-1");
        assertThat(row.getEventType()).isEqualTo(EventType.SUBMISSION_PASSED);
        assertThat(row.getSkillId()).isEqualTo("java");
        assertThat(row.getOccurredAt()).isEqualTo(NOW);
    }

    @Test
    void storesTimeTickWithoutQuestion() {
        recorder.record(new ProgressEvent("user-2", EventType.TIME_TICK,
                null, null, null, null, 30L, NOW));

        assertThat(repository.findAll())
                .singleElement()
                .satisfies(row -> {
                    assertThat(row.getEventType()).isEqualTo(EventType.TIME_TICK);
                    assertThat(row.getSkillId()).isNull();
                });
    }
}
