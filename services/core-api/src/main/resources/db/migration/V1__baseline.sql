-- Baseline: technology and version tables (design section 5.2).
-- Other tables are added in later migrations as their modules are built.

CREATE TABLE technology (
    id          BIGINT IDENTITY(1,1) PRIMARY KEY,
    code        NVARCHAR(50)  NOT NULL UNIQUE,   -- JAVA, SPRING_BOOT, SQL_SERVER ...
    name        NVARCHAR(100) NOT NULL,
    category    NVARCHAR(50)  NOT NULL
);

CREATE TABLE technology_version (
    id                  BIGINT IDENTITY(1,1) PRIMARY KEY,
    technology_id       BIGINT        NOT NULL REFERENCES technology(id),
    version_label       NVARCHAR(20)  NOT NULL,          -- "21", "3.5", "2022"
    release_date       DATE          NULL,
    support_status      NVARCHAR(20)  NOT NULL
        CHECK (support_status IN ('ACTIVE', 'LTS', 'MAINTENANCE', 'EOL')),
    deprecation_status  NVARCHAR(20)  NOT NULL DEFAULT 'NONE'
        CHECK (deprecation_status IN ('NONE', 'DEPRECATED', 'REMOVED')),
    eol_date            DATE          NULL,
    runner_image        NVARCHAR(200) NULL,
    CONSTRAINT uq_technology_version UNIQUE (technology_id, version_label)
);
