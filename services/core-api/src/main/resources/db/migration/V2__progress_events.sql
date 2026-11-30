-- Append-only log of learning actions (design section 9A.2).
-- user_id has no foreign key yet because the users table arrives with the identity module.

CREATE TABLE progress_event (
    id                    BIGINT IDENTITY(1,1) PRIMARY KEY,
    user_id               NVARCHAR(64)  NOT NULL,
    event_type            NVARCHAR(30)  NOT NULL
        CHECK (event_type IN ('ATTEMPT_STARTED', 'SUBMISSION_FAILED', 'SUBMISSION_PASSED', 'LESSON_COMPLETED', 'TIME_TICK')),
    question_id           NVARCHAR(100) NULL,
    skill_id              NVARCHAR(100) NULL,
    technology_version_id BIGINT        NULL REFERENCES technology_version(id),
    difficulty            NVARCHAR(10)  NULL
        CHECK (difficulty IN ('EASY', 'MEDIUM', 'HARD')),
    metric_value          BIGINT        NULL,              -- for example seconds for TIME_TICK
    occurred_at           DATETIME2(3)  NOT NULL           -- UTC
);

CREATE INDEX ix_progress_event_user_skill_time
    ON progress_event (user_id, skill_id, occurred_at);
