package com.codemaster.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.codemaster.H2MigrationConfig;
import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.JdbcTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;

/** Runs the real migrations, including V6, on H2 in SQL Server mode. */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:resetstore;MODE=MSSQLServer",
        "spring.datasource.username=sa",
        "spring.datasource.password="
})
@Import({H2MigrationConfig.class, JdbcPasswordResetStore.class})
class JdbcPasswordResetStoreTest {

    private static final Instant NOW = Instant.parse("2026-12-02T04:00:00Z");

    @Autowired
    private JdbcPasswordResetStore store;

    @Autowired
    private JdbcTemplate jdbc;

    private long newUser() {
        jdbc.update("INSERT INTO app_user (email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?)",
                "u" + System.nanoTime() + "@example.com", "U", "hash", java.sql.Timestamp.from(NOW));
        return jdbc.queryForObject("SELECT MAX(id) FROM app_user", Long.class);
    }

    @Test
    void storesAndFindsATokenByItsHash() {
        long user = newUser();
        store.insert(user, "hash-a", NOW, NOW.plus(Duration.ofHours(1)));

        PasswordResetStore.Stored found = store.findByHash("hash-a").orElseThrow();

        assertThat(found.userId()).isEqualTo(user);
        assertThat(found.used()).isFalse();
        assertThat(found.expiresAt()).isEqualTo(NOW.plus(Duration.ofHours(1)));
        assertThat(store.findByHash("other")).isEmpty();
    }

    @Test
    void aTokenCanBeUsedOnlyOnce() {
        long user = newUser();
        store.insert(user, "hash-b", NOW, NOW.plus(Duration.ofHours(1)));
        long id = store.findByHash("hash-b").orElseThrow().id();

        assertThat(store.markUsed(id, NOW)).isTrue();
        assertThat(store.markUsed(id, NOW)).isFalse();
        assertThat(store.findByHash("hash-b").orElseThrow().used()).isTrue();
    }

    @Test
    void invalidatingRetiresOnlyThatUsersUnusedTokens() {
        long first = newUser();
        long second = newUser();
        store.insert(first, "hash-c", NOW, NOW.plus(Duration.ofHours(1)));
        store.insert(second, "hash-d", NOW, NOW.plus(Duration.ofHours(1)));

        assertThat(store.invalidateUnused(first, NOW)).isEqualTo(1);

        assertThat(store.findByHash("hash-c").orElseThrow().used()).isTrue();
        assertThat(store.findByHash("hash-d").orElseThrow().used()).isFalse();
    }

    @Test
    void countsTokensCreatedSinceATime() {
        long user = newUser();
        store.insert(user, "hash-e", NOW.minus(Duration.ofHours(2)), NOW);
        store.insert(user, "hash-f", NOW.minus(Duration.ofMinutes(10)), NOW);
        store.insert(user, "hash-g", NOW, NOW);

        assertThat(store.countCreatedSince(user, NOW.minus(Duration.ofHours(1)))).isEqualTo(2);
    }
}
