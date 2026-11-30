-- Learner accounts for email and password sign-in (design section 5.2, Users).
-- The table is named app_user because USER is reserved in SQL Server.

CREATE TABLE app_user (
    id             BIGINT IDENTITY(1,1) PRIMARY KEY,
    email          NVARCHAR(254) NOT NULL,              -- stored lower-case
    display_name   NVARCHAR(100) NOT NULL,
    password_hash  NVARCHAR(100) NOT NULL,              -- BCrypt, never the plain password
    created_at     DATETIME2(3)  NOT NULL,
    CONSTRAINT uq_app_user_email UNIQUE (email)
);
