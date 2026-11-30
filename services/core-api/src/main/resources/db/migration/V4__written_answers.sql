-- Written answers for manual-review questions. The learner grades their own answer against the model
-- answer, so the verdict is a self-assessment and is recorded as such.

CREATE TABLE written_answer (
    id           BIGINT IDENTITY(1,1) PRIMARY KEY,
    user_id      NVARCHAR(64)   NOT NULL,
    question_id  NVARCHAR(100)  NOT NULL,
    body         NVARCHAR(10000) NOT NULL,
    submitted_at DATETIME2(3)   NOT NULL,
    verdict      NVARCHAR(20)   NULL
        CHECK (verdict IN ('MET', 'PARTLY_MET', 'NOT_MET')),
    reviewed_at  DATETIME2(3)   NULL
);

CREATE INDEX ix_written_answer_user_question
    ON written_answer (user_id, question_id);
