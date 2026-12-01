-- One-time links for choosing a new password. Only the SHA-256 hash of the link's token is stored.

CREATE TABLE password_reset_token (
    id          BIGINT IDENTITY(1,1) PRIMARY KEY,
    user_id     BIGINT        NOT NULL REFERENCES app_user(id),
    token_hash  NVARCHAR(64)  NOT NULL,
    created_at  DATETIME2(3)  NOT NULL,
    expires_at  DATETIME2(3)  NOT NULL,
    used_at     DATETIME2(3)  NULL,
    CONSTRAINT uq_password_reset_token_hash UNIQUE (token_hash)
);

CREATE INDEX ix_password_reset_token_user ON password_reset_token (user_id);
