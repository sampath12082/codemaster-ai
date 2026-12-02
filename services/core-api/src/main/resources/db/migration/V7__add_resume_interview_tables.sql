-- Resume-based mock interviews. A resume row exists for every file that reached the scanner, including rejected
-- ones (with the reason), but a file is written to storage only when scan_status is VERIFIED. The original
-- filename is kept only as a SHA-256 hash: it is client-controlled text and is never used as a path.

CREATE TABLE resume (
    id                  NVARCHAR(36)   NOT NULL PRIMARY KEY,        -- UUID text
    user_id             BIGINT         NULL REFERENCES app_user(id), -- null until a portal upload is claimed
    candidate_ref       NVARCHAR(100)  NULL,                         -- the portal's own id for the candidate
    source              NVARCHAR(10)   NOT NULL
        CONSTRAINT ck_resume_source CHECK (source IN ('USER', 'PORTAL')),
    storage_key         NVARCHAR(80)   NULL,                         -- generated name, set only when VERIFIED
    filename_hash       NVARCHAR(64)   NOT NULL,                     -- SHA-256 of the client filename
    content_sha256      NVARCHAR(64)   NOT NULL,
    mime_type           NVARCHAR(100)  NOT NULL,                     -- decided by byte inspection, not the client
    size_bytes          BIGINT         NOT NULL,
    scan_status         NVARCHAR(10)   NOT NULL
        CONSTRAINT ck_resume_scan_status CHECK (scan_status IN ('PENDING', 'VERIFIED', 'REJECTED')),
    rejection_reason    NVARCHAR(300)  NULL,
    summary_json        NVARCHAR(MAX)  NULL,                         -- extracted skills, experience, projects, education
    launch_token_hash   NVARCHAR(64)   NULL,
    launch_expires_at   DATETIME2(3)   NULL,
    created_at          DATETIME2(3)   NOT NULL,
    scanned_at          DATETIME2(3)   NULL,
    CONSTRAINT ck_resume_verified_has_key CHECK (scan_status <> 'VERIFIED' OR storage_key IS NOT NULL),
    CONSTRAINT ck_resume_rejected_has_reason CHECK (scan_status <> 'REJECTED' OR rejection_reason IS NOT NULL)
);

CREATE INDEX ix_resume_user ON resume (user_id);
CREATE INDEX ix_resume_launch_token ON resume (launch_token_hash);

-- An interview session built from one verified resume. The plan is the questions and follow-ups chosen for it.
CREATE TABLE resume_interview (
    id          NVARCHAR(36)  NOT NULL PRIMARY KEY,
    resume_id   NVARCHAR(36)  NOT NULL REFERENCES resume(id),
    user_id     BIGINT        NOT NULL REFERENCES app_user(id),
    plan_json   NVARCHAR(MAX) NOT NULL,
    created_at  DATETIME2(3)  NOT NULL
);

CREATE INDEX ix_resume_interview_resume ON resume_interview (resume_id);
CREATE INDEX ix_resume_interview_user ON resume_interview (user_id);
