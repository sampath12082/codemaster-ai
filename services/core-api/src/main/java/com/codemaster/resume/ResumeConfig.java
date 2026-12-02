package com.codemaster.resume;

import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Wires the resume pipeline. ClamAV is used only when {@code codemaster.resume.clamav.enabled} is true. */
@Configuration
@EnableScheduling
@EnableConfigurationProperties(ResumeProperties.class)
public class ResumeConfig {

    @Bean
    MalwareScannerService malwareScannerService(ResumeProperties properties) {
        ResumeProperties.Clamav clamav = properties.clamav();
        return clamav.enabled()
                ? new ClamAvMalwareScanner(clamav.host(), clamav.port(), clamav.timeoutMs())
                : new SignatureMalwareScanner();
    }

    @Bean
    ResumeSecurityPipeline resumeSecurityPipeline(MalwareScannerService scanner) {
        return new ResumeSecurityPipeline(scanner);
    }

    @Bean
    UploadRateLimiter uploadRateLimiter(ResumeProperties properties, Clock clock) {
        ResumeProperties.UploadLimit limit = properties.uploadLimit();
        return new UploadRateLimiter(limit.max(), Duration.ofMinutes(limit.windowMinutes()), clock);
    }

    @Bean
    SafeResumeStorage safeResumeStorage(ResumeProperties properties) {
        return new SafeResumeStorage(Path.of(properties.storageDir()));
    }
}
