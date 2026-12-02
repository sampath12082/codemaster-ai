-- Recent sign-ins, shown on the account page. No IP address and no full user-agent string is kept: only a short
-- summary such as "Chrome on Windows". The application keeps the newest 10 rows per user.
CREATE TABLE login_activity (
    id            BIGINT IDENTITY(1,1) PRIMARY KEY,
    user_id       BIGINT        NOT NULL REFERENCES app_user(id),
    signed_in_at  DATETIME2(3)  NOT NULL,
    device        NVARCHAR(100) NOT NULL
);

CREATE INDEX ix_login_activity_user_time ON login_activity (user_id, signed_in_at);
