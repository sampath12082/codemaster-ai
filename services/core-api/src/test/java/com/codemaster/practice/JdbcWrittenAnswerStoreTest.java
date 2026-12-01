package com.codemaster.practice;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import com.codemaster.H2MigrationConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.JdbcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;

/** Runs the real Flyway migrations on H2 in SQL Server mode and checks the store against them. */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:written;MODE=MSSQLServer",
        "spring.datasource.username=sa",
        "spring.datasource.password="
})
@Import({H2MigrationConfig.class, JdbcWrittenAnswerStore.class})
class JdbcWrittenAnswerStoreTest {

    private static final Instant NOW = Instant.parse("2026-11-30T04:00:00Z");

    @Autowired
    private JdbcWrittenAnswerStore store;

    @Test
    void storesAnswerUnreviewedThenRecordsTheVerdictOnce() {
        long id = store.insert("user-1", "aws-001-sqs-poison-messages", "My answer", NOW);

        WrittenAnswerStore.Stored before = store.find(id).orElseThrow();
        assertThat(before.userId()).isEqualTo("user-1");
        assertThat(before.questionId()).isEqualTo("aws-001-sqs-poison-messages");
        assertThat(before.verdict()).isNull();

        assertThat(store.markReviewed(id, SelfVerdict.PARTLY_MET, NOW)).isTrue();
        assertThat(store.markReviewed(id, SelfVerdict.MET, NOW)).isFalse();
        assertThat(store.find(id).orElseThrow().verdict()).isEqualTo(SelfVerdict.PARTLY_MET);
    }

    @Test
    void unknownAnswerIsEmpty() {
        assertThat(store.find(999_999L)).isEmpty();
    }
}
