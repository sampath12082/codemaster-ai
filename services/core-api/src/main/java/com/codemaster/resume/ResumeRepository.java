package com.codemaster.resume;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** JDBC access to the resume and resume_interview tables (migration V7). */
@Repository
public class ResumeRepository {

    public enum Status { PENDING, VERIFIED, REJECTED }

    public enum Source { USER, PORTAL }

    public record Row(
            String id,
            Long userId,
            String candidateRef,
            Source source,
            String storageKey,
            String mimeType,
            long sizeBytes,
            Status status,
            String rejectionReason,
            String summaryJson,
            Instant createdAt) {
    }

    public record InterviewRow(String id, String resumeId, long userId, String planJson, Instant createdAt) {
    }

    private static final String COLUMNS = "id, user_id, candidate_ref, source, storage_key, mime_type, size_bytes, "
            + "scan_status, rejection_reason, summary_json, created_at";

    private static final RowMapper<Row> ROW = (rs, n) -> new Row(
            rs.getString("id"),
            (Long) rs.getObject("user_id"),
            rs.getString("candidate_ref"),
            Source.valueOf(rs.getString("source")),
            rs.getString("storage_key"),
            rs.getString("mime_type"),
            rs.getLong("size_bytes"),
            Status.valueOf(rs.getString("scan_status")),
            rs.getString("rejection_reason"),
            rs.getString("summary_json"),
            rs.getTimestamp("created_at").toInstant());

    private final JdbcTemplate jdbc;

    public ResumeRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void insertPending(String id, Long userId, String candidateRef, Source source, String filenameHash,
                              String contentSha256, String mimeType, long sizeBytes, Instant now) {
        jdbc.update("INSERT INTO resume (id, user_id, candidate_ref, source, filename_hash, content_sha256, mime_type, "
                        + "size_bytes, scan_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)",
                id, userId, candidateRef, source.name(), filenameHash, contentSha256, mimeType, sizeBytes,
                Timestamp.from(now));
    }

    public void markVerified(String id, String storageKey, String mimeType, String summaryJson, String launchHash,
                             Instant launchExpires, Instant now) {
        jdbc.update("UPDATE resume SET scan_status = 'VERIFIED', storage_key = ?, mime_type = ?, summary_json = ?, "
                        + "launch_token_hash = ?, launch_expires_at = ?, scanned_at = ? WHERE id = ?",
                storageKey, mimeType, summaryJson, launchHash, launchExpires == null ? null : Timestamp.from(launchExpires),
                Timestamp.from(now), id);
    }

    public void markRejected(String id, String reason, Instant now) {
        jdbc.update("UPDATE resume SET scan_status = 'REJECTED', rejection_reason = ?, storage_key = NULL, "
                        + "launch_token_hash = NULL, launch_expires_at = NULL, scanned_at = ? WHERE id = ?",
                truncate(reason, 300), Timestamp.from(now), id);
    }

    public Optional<Row> find(String id) {
        List<Row> rows = jdbc.query("SELECT " + COLUMNS + " FROM resume WHERE id = ?", ROW, id);
        return rows.stream().findFirst();
    }

    public Optional<Row> findByLaunchHash(String hash, Instant now) {
        List<Row> rows = jdbc.query("SELECT " + COLUMNS + " FROM resume WHERE launch_token_hash = ? "
                + "AND launch_expires_at > ? AND scan_status = 'VERIFIED'", ROW, hash, Timestamp.from(now));
        return rows.stream().findFirst();
    }

    /** Binds an unclaimed portal resume to a learner and spends its launch token. True only for the first claim. */
    public boolean claim(String id, String launchHash, long userId) {
        return jdbc.update("UPDATE resume SET user_id = ?, launch_token_hash = NULL, launch_expires_at = NULL "
                + "WHERE id = ? AND launch_token_hash = ? AND user_id IS NULL", userId, id, launchHash) == 1;
    }

    /** Resumes created before the cutoff, whatever their status. */
    public List<Row> findCreatedBefore(Instant cutoff) {
        return jdbc.query("SELECT " + COLUMNS + " FROM resume WHERE created_at < ?", ROW, Timestamp.from(cutoff));
    }

    /** Removes a resume and the interviews built from it. */
    public void delete(String id) {
        jdbc.update("DELETE FROM resume_interview WHERE resume_id = ?", id);
        jdbc.update("DELETE FROM resume WHERE id = ?", id);
    }

    public void insertInterview(String id, String resumeId, long userId, String planJson, Instant now) {
        jdbc.update("INSERT INTO resume_interview (id, resume_id, user_id, plan_json, created_at) VALUES (?, ?, ?, ?, ?)",
                id, resumeId, userId, planJson, Timestamp.from(now));
    }

    public Optional<InterviewRow> findInterview(String id) {
        List<InterviewRow> rows = jdbc.query(
                "SELECT id, resume_id, user_id, plan_json, created_at FROM resume_interview WHERE id = ?",
                (rs, n) -> new InterviewRow(rs.getString("id"), rs.getString("resume_id"), rs.getLong("user_id"),
                        rs.getString("plan_json"), rs.getTimestamp("created_at").toInstant()),
                id);
        return rows.stream().findFirst();
    }

    private static String truncate(String text, int max) {
        return text.length() <= max ? text : text.substring(0, max);
    }
}
