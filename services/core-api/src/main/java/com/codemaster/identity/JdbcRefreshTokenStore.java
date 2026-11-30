package com.codemaster.identity;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcRefreshTokenStore implements RefreshTokenStore {

    private final JdbcTemplate jdbc;

    public JdbcRefreshTokenStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void insert(long userId, String tokenHash, Instant createdAt, Instant expiresAt) {
        jdbc.update("INSERT INTO refresh_token (user_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?)",
                userId, tokenHash, Timestamp.from(createdAt), Timestamp.from(expiresAt));
    }

    @Override
    public Optional<Stored> findByHash(String tokenHash) {
        List<Stored> rows = jdbc.query(
                "SELECT id, user_id, expires_at, revoked_at FROM refresh_token WHERE token_hash = ?",
                (rs, n) -> new Stored(rs.getLong("id"), rs.getLong("user_id"),
                        rs.getTimestamp("expires_at").toInstant(), rs.getTimestamp("revoked_at") != null),
                tokenHash);
        return rows.stream().findFirst();
    }

    @Override
    public boolean markRevoked(long id, Instant revokedAt) {
        return jdbc.update("UPDATE refresh_token SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL",
                Timestamp.from(revokedAt), id) == 1;
    }

    @Override
    public int revokeAllFor(long userId, Instant revokedAt) {
        return jdbc.update("UPDATE refresh_token SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL",
                Timestamp.from(revokedAt), userId);
    }
}
