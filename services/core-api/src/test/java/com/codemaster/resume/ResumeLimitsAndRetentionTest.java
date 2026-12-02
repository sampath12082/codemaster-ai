package com.codemaster.resume;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** The per-user upload limit and the deletion of resumes, by hand and by age. */
@SpringBootTest
@AutoConfigureMockMvc
class ResumeLimitsAndRetentionTest {

    private static final Path STORAGE = newStorage();

    private static Path newStorage() {
        try {
            Path dir = Files.createTempDirectory("cm-resumes-limits-");
            dir.toFile().deleteOnExit();
            return dir;
        } catch (IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> "jdbc:h2:mem:resumelimits;MODE=MSSQLServer");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("codemaster.security.jwt-secret", () -> "integration-test-secret-0123456789-abcdef");
        registry.add("codemaster.resume.storage-dir", STORAGE::toString);
        registry.add("codemaster.resume.upload-limit.max", () -> "3");
        registry.add("codemaster.resume.upload-limit.window-minutes", () -> "10");
    }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper json;

    @Autowired
    private ResumeService resumes;

    private String signIn(String name) throws Exception {
        String email = name + System.nanoTime() + "@example.com";
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"displayName\":\"" + name + "\",\"password\":\"Resume-Test-2026!\"}"))
                .andExpect(status().isCreated());
        String login = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"Resume-Test-2026!\"}"))
                .andReturn().getResponse().getContentAsString();
        return "Bearer " + json.readTree(login).get("token").asText();
    }

    private MockHttpServletRequestBuilder upload(String name, byte[] data, String auth) {
        return multipart("/api/v1/resumes/ingest").file(new MockMultipartFile("file", name, "application/pdf", data))
                .header("Authorization", auth);
    }

    // ---- limiter ----

    @Test
    void the_limiter_allows_the_maximum_then_refuses_until_the_window_passes() {
        Instant[] now = {Instant.parse("2026-12-02T10:00:00Z")};
        Clock clock = new Clock() {
            @Override
            public java.time.ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(java.time.ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return now[0];
            }
        };
        UploadRateLimiter limiter = new UploadRateLimiter(2, Duration.ofMinutes(10), clock);

        limiter.acquire("user:1");
        now[0] = now[0].plusSeconds(60);
        limiter.acquire("user:1");
        limiter.acquire("user:2");
        assertThatThrownBy(() -> limiter.acquire("user:1"))
                .isInstanceOfSatisfying(UploadRateLimiter.LimitExceededException.class,
                        e -> assertThat(e.retryAfterSeconds()).isBetween(530L, 541L));

        now[0] = now[0].plus(Duration.ofMinutes(9)).plusSeconds(1);
        assertThatCode(() -> limiter.acquire("user:1")).doesNotThrowAnyException();
    }

    @Test
    void a_learner_who_uploads_too_often_gets_429_with_retry_after_and_others_are_not_affected() throws Exception {
        String busy = signIn("busy");
        byte[] bad = ResumeFixtures.fakeExecutable();
        for (int i = 0; i < 3; i++) {
            mvc.perform(upload("r.pdf", bad, busy)).andExpect(status().isUnprocessableEntity());
        }
        mvc.perform(upload("r.pdf", ResumeFixtures.validPdf(), busy))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.code").value("UPLOAD_RATE_LIMITED"))
                .andExpect(header().exists("Retry-After"));

        mvc.perform(upload("r.pdf", ResumeFixtures.validPdf(), signIn("calm"))).andExpect(status().isCreated());
    }

    // ---- deletion ----

    @Test
    void a_learner_can_delete_their_own_resume_and_its_file_and_interviews_go_with_it() throws Exception {
        String auth = signIn("owner");
        String id = json.readTree(mvc.perform(upload("r.pdf", ResumeFixtures.validPdf(), auth))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).get("resumeId").asText();
        mvc.perform(post("/api/v1/resumes/" + id + "/interview").header("Authorization", auth)).andExpect(status().isCreated());
        String key = jdbc.queryForObject("SELECT storage_key FROM resume WHERE id = ?", String.class, id);
        assertThat(Files.exists(STORAGE.resolve(key))).isTrue();

        mvc.perform(delete("/api/v1/resumes/" + id).header("Authorization", signIn("stranger")))
                .andExpect(status().isNotFound());
        assertThat(Files.exists(STORAGE.resolve(key))).isTrue();

        mvc.perform(delete("/api/v1/resumes/" + id).header("Authorization", auth)).andExpect(status().isNoContent());
        assertThat(Files.exists(STORAGE.resolve(key))).isFalse();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM resume WHERE id = ?", Integer.class, id)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM resume_interview WHERE resume_id = ?", Integer.class, id)).isZero();
        mvc.perform(get("/api/v1/resumes/" + id).header("Authorization", auth)).andExpect(status().isNotFound());
    }

    @Test
    void old_resumes_are_purged_with_their_files_and_recent_ones_are_kept() throws Exception {
        String auth = signIn("aging");
        String oldId = ingest(auth);
        String newId = ingest(auth);
        String rejectedId = json.readTree(mvc.perform(upload("r.pdf", ResumeFixtures.fakeExecutable(), auth))
                .andReturn().getResponse().getContentAsString()).get("resumeId").asText();
        String oldKey = jdbc.queryForObject("SELECT storage_key FROM resume WHERE id = ?", String.class, oldId);
        String newKey = jdbc.queryForObject("SELECT storage_key FROM resume WHERE id = ?", String.class, newId);

        jdbc.update("UPDATE resume SET created_at = ? WHERE id IN (?, ?)",
                java.sql.Timestamp.from(Instant.now().minus(Duration.ofDays(45))), oldId, rejectedId);

        int removed = resumes.purgeCreatedBefore(Instant.now().minus(Duration.ofDays(30)));

        assertThat(removed).isGreaterThanOrEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM resume WHERE id IN (?, ?)", Integer.class, oldId, rejectedId)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM resume WHERE id = ?", Integer.class, newId)).isEqualTo(1);
        assertThat(Files.exists(STORAGE.resolve(oldKey))).isFalse();
        assertThat(Files.exists(STORAGE.resolve(newKey))).isTrue();
    }

    private String ingest(String auth) throws Exception {
        // Each learner has 3 uploads per window, so uploads here are spread over two sign-ins' worth of allowance.
        return json.readTree(mvc.perform(upload("r.pdf", ResumeFixtures.validPdf(), auth)).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString()).get("resumeId").asText();
    }
}
