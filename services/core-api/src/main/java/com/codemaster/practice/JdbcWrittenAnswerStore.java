package com.codemaster.practice;

import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;

@Repository
public class JdbcWrittenAnswerStore implements WrittenAnswerStore {

    private final JdbcTemplate jdbc;

    public JdbcWrittenAnswerStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public long insert(String userId, String questionId, String body, Instant submittedAt) {
        GeneratedKeyHolder keys = new GeneratedKeyHolder();
        jdbc.update(connection -> {
            var ps = connection.prepareStatement(
                    "INSERT INTO written_answer (user_id, question_id, body, submitted_at) VALUES (?, ?, ?, ?)",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, userId);
            ps.setString(2, questionId);
            ps.setString(3, body);
            ps.setTimestamp(4, Timestamp.from(submittedAt));
            return ps;
        }, keys);
        return keys.getKey().longValue();
    }

    @Override
    public Optional<Stored> find(long id) {
        List<Stored> rows = jdbc.query(
                "SELECT id, user_id, question_id, verdict FROM written_answer WHERE id = ?",
                (rs, n) -> new Stored(rs.getLong("id"), rs.getString("user_id"), rs.getString("question_id"),
                        rs.getString("verdict") == null ? null : SelfVerdict.valueOf(rs.getString("verdict"))),
                id);
        return rows.stream().findFirst();
    }

    @Override
    public boolean markReviewed(long id, SelfVerdict verdict, Instant reviewedAt) {
        int changed = jdbc.update(
                "UPDATE written_answer SET verdict = ?, reviewed_at = ? WHERE id = ? AND verdict IS NULL",
                verdict.name(), Timestamp.from(reviewedAt), id);
        return changed == 1;
    }
}
