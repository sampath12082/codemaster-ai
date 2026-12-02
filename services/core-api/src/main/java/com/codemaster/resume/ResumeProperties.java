package com.codemaster.resume;

import java.nio.charset.StandardCharsets;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/** Settings under {@code codemaster.resume}. An empty portal key or secret closes the portal path. */
@ConfigurationProperties("codemaster.resume")
public record ResumeProperties(
        @DefaultValue("./data/resumes") String storageDir,
        @DefaultValue("5242880") long maxBytes,
        @DefaultValue("") String portalApiKey,
        @DefaultValue("") String portalHmacSecret,
        @DefaultValue Clamav clamav) {

    public record Clamav(
            @DefaultValue("false") boolean enabled,
            @DefaultValue("localhost") String host,
            @DefaultValue("3310") int port,
            @DefaultValue("10000") int timeoutMs) {
    }

    /** The portal is usable only with a key and an HMAC secret of at least 32 bytes. */
    public boolean portalEnabled() {
        return portalApiKey != null && !portalApiKey.isBlank()
                && portalHmacSecret != null
                && portalHmacSecret.getBytes(StandardCharsets.UTF_8).length >= 32;
    }
}
