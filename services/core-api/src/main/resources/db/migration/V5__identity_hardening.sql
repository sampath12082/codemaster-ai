-- Roles on accounts, and refresh tokens. Refresh tokens are stored as SHA-256 hashes, never as the raw value.

ALTER TABLE app_user ADD role_name NVARCHAR(20) NOT NULL DEFAULT 'LEARNER';
GO
ALTER TABLE app_user ADD CONSTRAINT ck_app_user_role CHECK (role_name IN ('LEARNER', 'ADMIN'));

CREATE TABLE refresh_token (
    id          BIGINT IDENTITY(1,1) PRIMARY KEY,
    user_id     BIGINT        NOT NULL REFERENCES app_user(id),
    token_hash  NVARCHAR(64)  NOT NULL,
    created_at  DATETIME2(3)  NOT NULL,
    expires_at  DATETIME2(3)  NOT NULL,
    revoked_at  DATETIME2(3)  NULL,
    CONSTRAINT uq_refresh_token_hash UNIQUE (token_hash)
);

CREATE INDEX ix_refresh_token_user ON refresh_token (user_id);
