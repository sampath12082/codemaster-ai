package com.codemaster;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.boot.autoconfigure.flyway.FlywayConfigurationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

/**
 * Tests run the real migrations on H2. The migrations are written for SQL Server, which needs the GO batch
 * separator where one statement uses a column that an earlier statement adds. H2 rejects GO, so the tests
 * migrate from a copy with those lines removed. This does not replace a check against SQL Server.
 */
@Configuration
public class H2MigrationConfig {

    @Bean
    FlywayConfigurationCustomizer withoutBatchSeparators() {
        return configuration -> configuration.locations("filesystem:" + copyWithoutBatchSeparators());
    }

    private static Path copyWithoutBatchSeparators() {
        try {
            Path directory = Files.createTempDirectory("cm-h2-migrations-");
            directory.toFile().deleteOnExit();
            for (Resource script : new PathMatchingResourcePatternResolver()
                    .getResources("classpath:db/migration/*.sql")) {
                String sql = script.getContentAsString(StandardCharsets.UTF_8);
                Path copy = directory.resolve(script.getFilename());
                Files.writeString(copy, sql.replaceAll("(?mi)^[ \\t]*GO[ \\t]*\\r?$", ""));
                copy.toFile().deleteOnExit();
            }
            return directory;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
