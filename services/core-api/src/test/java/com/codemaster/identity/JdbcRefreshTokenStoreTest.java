package com.codemaster.identity;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import com.codemaster.H2MigrationConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.jdbc.JdbcTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;

/** Runs the real migrations, including V5, on H2 in SQL Server mode and checks the refresh token store. */
@JdbcTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:refresh;MODE=MSSQLServer",
        "spring.datasource.username=sa",
        "spring.datasource.password="
})
@Import({H2MigrationConfig.class, JdbcRefreshTokenStore.class})
class JdbcRefreshTokenStoreTest {

    private static final Instant NOW = Instant.parse("2026-11-30T04:00:00Z");

    @Autowired
    private JdbcRefreshTokenStore store;

    @Autowired
    private JdbcTemplate jdbc;

    private long newUser() {
        jdbc.update("INSERT INTO app_user (email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?)",
                "u" + System.nanoTime() + "@example.com", "U", "hash", java.sql.Timestamp.from(NOW));
        return jdbc.queryForObject("SELECT MAX(id) FROM app_user", Long.class);
    }

    @Test
    void storesAHashAndRevokesOnce() {
        long user = newUser();
        store.insert(user, "hash-1", NOW, NOW.plusSeconds(60));

        RefreshTokenStore.Stored stored = store.findByHash("hash-1").orElseThrow();
        assertThat(stored.userId()).isEqualTo(user);
        assertThat(stored.revoked()).isFalse();

        assertThat(store.markRevoked(stored.id(), NOW)).isTrue();
        assertThat(store.markRevoked(stored.id(), NOW)).isFalse();
        assertThat(store.findByHash("hash-1").orElseThrow().revoked()).isTrue();
    }

    @Test
    void revokeAllOnlyTouchesThatUsersLiveTokens() {
        long alice = newUser();
        long bob = newUser();
        store.insert(alice, "alice-1", NOW, NOW.plusSeconds(60));
        store.insert(alice, "alice-2", NOW, NOW.plusSeconds(60));
        store.insert(bob, "bob-1", NOW, NOW.plusSeconds(60));

        assertThat(store.revokeAllFor(alice, NOW)).isEqualTo(2);
        assertThat(store.findByHash("bob-1").orElseThrow().revoked()).isFalse();
    }
}
