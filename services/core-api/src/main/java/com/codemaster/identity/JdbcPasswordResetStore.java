package com.codemaster.identity;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcPasswordResetStore implements PasswordResetStore {

    private final JdbcTemplate jdbc;

    public JdbcPasswordResetStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void insert(long userId, String tokenHash, Instant createdAt, Instant expiresAt) {
        jdbc.update("INSERT INTO password_reset_token (user_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?)",
                userId, tokenHash, Timestamp.from(createdAt), Timestamp.from(expiresAt));
    }

    @Override
    public Optional<Stored> findByHash(String tokenHash) {
        List<Stored> rows = jdbc.query(
                "SELECT id, user_id, expires_at, used_at FROM password_reset_token WHERE token_hash = ?",
                (rs, n) -> new Stored(rs.getLong("id"), rs.getLong("user_id"),
                        rs.getTimestamp("expires_at").toInstant(), rs.getTimestamp("used_at") != null),
                tokenHash);
        return rows.stream().findFirst();
    }

    @Override
    public boolean markUsed(long id, Instant usedAt) {
        return jdbc.update("UPDATE password_reset_token SET used_at = ? WHERE id = ? AND used_at IS NULL",
                Timestamp.from(usedAt), id) == 1;
    }

    @Override
    public int invalidateUnused(long userId, Instant at) {
        return jdbc.update("UPDATE password_reset_token SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
                Timestamp.from(at), userId);
    }

    @Override
    public int countCreatedSince(long userId, Instant since) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM password_reset_token WHERE user_id = ? AND created_at >= ?",
                Integer.class, userId, Timestamp.from(since));
        return count == null ? 0 : count;
    }
}
