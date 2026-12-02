package com.codemaster.resume;

import java.time.Clock;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Deletes resumes (file, record and interview plans) once they are older than {@code retention-days}. */
@Component
public class ResumeRetention {

    private static final Logger LOG = LoggerFactory.getLogger(ResumeRetention.class);

    private final ResumeService resumes;
    private final ResumeProperties properties;
    private final Clock clock;

    public ResumeRetention(ResumeService resumes, ResumeProperties properties, Clock clock) {
        this.resumes = resumes;
        this.properties = properties;
        this.clock = clock;
    }

    /** Daily at 03:30 server time unless {@code codemaster.resume.retention-cron} says otherwise. */
    @Scheduled(cron = "${codemaster.resume.retention-cron:0 30 3 * * *}")
    public void purge() {
        if (properties.retentionDays() <= 0) {
            return;
        }
        int removed = resumes.purgeCreatedBefore(clock.instant().minus(Duration.ofDays(properties.retentionDays())));
        if (removed > 0) {
            LOG.info("Deleted {} resume(s) older than {} days", removed, properties.retentionDays());
        }
    }
}
