package com.codemaster.identity;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** SQL behind the account page: sessions, sign-in activity, export and deletion of one learner's data. */
@Repository
public class JdbcAccountDataStore {

    static final int KEPT_SIGN_INS = 10;

    public record SignIn(Instant at, String device) {
    }

    public record ProgressRow(String eventType, String questionId, String skillId, String difficulty,
            Long metricValue, Instant occurredAt) {
    }

    public record WrittenAnswerRow(String questionId, String body, Instant submittedAt, String verdict) {
    }

    private final JdbcTemplate jdbc;

    public JdbcAccountDataStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public int countLiveSessions(long userId, Instant now) {
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM refresh_token WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?",
                Integer.class, userId, Timestamp.from(now));
        return n == null ? 0 : n;
    }

    /**
     * Ends every live session of the user except the one with this hash (null keeps none). The rows are deleted, not
     * marked revoked: presenting a revoked token is read as theft and ends all sessions, so an ended device that
     * tries to renew must simply be unknown, or it would sign out the device that is staying.
     */
    public int endSessionsExcept(long userId, String keepTokenHash) {
        if (keepTokenHash == null) {
            return jdbc.update("DELETE FROM refresh_token WHERE user_id = ? AND revoked_at IS NULL", userId);
        }
        return jdbc.update("DELETE FROM refresh_token WHERE user_id = ? AND revoked_at IS NULL AND token_hash <> ?",
                userId, keepTokenHash);
    }

    public void recordSignIn(long userId, Instant at, String device) {
        jdbc.update("INSERT INTO login_activity (user_id, signed_in_at, device) VALUES (?, ?, ?)",
                userId, Timestamp.from(at), device);
        jdbc.update("DELETE FROM login_activity WHERE user_id = ? AND id IN ("
                + "SELECT id FROM login_activity WHERE user_id = ? ORDER BY signed_in_at DESC, id DESC OFFSET "
                + KEPT_SIGN_INS + " ROWS)", userId, userId);
    }

    public List<SignIn> recentSignIns(long userId) {
        return jdbc.query("SELECT signed_in_at, device FROM login_activity WHERE user_id = ? "
                        + "ORDER BY signed_in_at DESC, id DESC OFFSET 0 ROWS FETCH NEXT " + KEPT_SIGN_INS + " ROWS ONLY",
                (rs, n) -> new SignIn(rs.getTimestamp("signed_in_at").toInstant(), rs.getString("device")), userId);
    }

    public List<ProgressRow> progressOf(long userId) {
        return jdbc.query("SELECT event_type, question_id, skill_id, difficulty, metric_value, occurred_at "
                        + "FROM progress_event WHERE user_id = ? ORDER BY occurred_at, id",
                (rs, n) -> {
                    long metric = rs.getLong("metric_value");
                    Long metricValue = rs.wasNull() ? null : metric;
                    return new ProgressRow(rs.getString("event_type"), rs.getString("question_id"),
                            rs.getString("skill_id"), rs.getString("difficulty"), metricValue,
                            rs.getTimestamp("occurred_at").toInstant());
                }, String.valueOf(userId));
    }

    public List<WrittenAnswerRow> writtenAnswersOf(long userId) {
        return jdbc.query("SELECT question_id, body, submitted_at, verdict FROM written_answer "
                        + "WHERE user_id = ? ORDER BY submitted_at, id",
                (rs, n) -> new WrittenAnswerRow(rs.getString("question_id"), rs.getString("body"),
                        rs.getTimestamp("submitted_at").toInstant(), rs.getString("verdict")),
                String.valueOf(userId));
    }

    /** Deletes everything stored for the learner, children first because of the foreign keys on app_user. */
    public void deleteAllOf(long userId) {
        String progressKey = String.valueOf(userId);
        jdbc.update("DELETE FROM login_activity WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM refresh_token WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM password_reset_token WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM progress_event WHERE user_id = ?", progressKey);
        jdbc.update("DELETE FROM written_answer WHERE user_id = ?", progressKey);
        jdbc.update("DELETE FROM app_user WHERE id = ?", userId);
    }
}
