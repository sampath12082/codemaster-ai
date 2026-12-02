package com.codemaster.resume;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.codemaster.catalog.QuestionCatalog;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.Instant;
import java.util.List;
import java.util.stream.Stream;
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
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** The resume API end to end on H2 with Flyway V1 to V7: scanning, storage, portal sign-in, claiming and planning. */
@SpringBootTest
@AutoConfigureMockMvc
class ResumeApiTest {

    static final String PORTAL_KEY = "portal-key-1";
    static final String PORTAL_SECRET = "portal-hmac-secret-0123456789-abcdefghijkl";
    private static final Path STORAGE = newStorage();

    private static Path newStorage() {
        try {
            Path dir = Files.createTempDirectory("cm-resumes-");
            dir.toFile().deleteOnExit();
            return dir;
        } catch (IOException e) {
            throw new java.io.UncheckedIOException(e);
        }
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> "jdbc:h2:mem:resumeapi;MODE=MSSQLServer");
        registry.add("spring.datasource.username", () -> "sa");
        registry.add("spring.datasource.password", () -> "");
        registry.add("codemaster.security.jwt-secret", () -> "integration-test-secret-0123456789-abcdef");
        registry.add("codemaster.resume.storage-dir", STORAGE::toString);
        registry.add("codemaster.resume.portal-api-key", () -> PORTAL_KEY);
        registry.add("codemaster.resume.portal-hmac-secret", () -> PORTAL_SECRET);
        registry.add("codemaster.resume.upload-limit.max", () -> "100");
        registry.add("codemaster.public-url", () -> "https://codemaster.test");
    }

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private ObjectMapper json;

    @Autowired
    private QuestionCatalog catalog;

    // ---- helpers ----

    private String signIn(String name) throws Exception {
        String email = name + System.nanoTime() + "@example.com";
        mvc.perform(post("/api/v1/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"displayName\":\"" + name + "\",\"password\":\"Resume-Test-2026!\"}"))
                .andExpect(status().isCreated());
        MvcResult login = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"" + email + "\",\"password\":\"Resume-Test-2026!\"}"))
                .andExpect(status().isOk()).andReturn();
        return json.readTree(login.getResponse().getContentAsString()).get("token").asText();
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    private MockHttpServletRequestBuilder upload(String filename, byte[] content) {
        return multipart("/api/v1/resumes/ingest")
                .file(new MockMultipartFile("file", filename, "application/octet-stream", content));
    }

    private JsonNode body(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsString());
    }

    private static long storedFiles() throws IOException {
        try (Stream<Path> files = Files.list(STORAGE)) {
            return files.count();
        }
    }

    private MockHttpServletRequestBuilder portalUpload(String filename, byte[] content, String candidate, long epoch,
                                                       String signatureSha, String headerSha) {
        String signature = PortalAuthenticationFilter.sign(PORTAL_SECRET, String.valueOf(epoch), candidate, signatureSha);
        return upload(filename, content)
                .header("X-Portal-Key", PORTAL_KEY)
                .header("X-Portal-Timestamp", String.valueOf(epoch))
                .header("X-Portal-Candidate", candidate)
                .header("X-Portal-Content-Sha256", headerSha)
                .header("X-Portal-Signature", signature);
    }

    private MockHttpServletRequestBuilder portalUpload(String filename, byte[] content, String candidate) {
        String sha = ResumeService.sha256Hex(content);
        return portalUpload(filename, content, candidate, Instant.now().getEpochSecond(), sha, sha);
    }

    // ---- migration ----

    @Test
    void flyway_applied_every_migration_through_v7() {
        List<String> versions = jdbc.queryForList("SELECT \"version\" FROM \"flyway_schema_history\" WHERE \"success\" = TRUE ORDER BY \"installed_rank\"", String.class);
        assertThat(versions).contains("1", "2", "3", "4", "5", "6", "7");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM resume", Integer.class)).isNotNull();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM resume_interview", Integer.class)).isNotNull();
    }

    // ---- learner upload ----

    @Test
    void a_valid_pdf_is_verified_stored_under_a_generated_name_and_gets_a_tailored_interview() throws Exception {
        String token = signIn("pdf");
        long before = storedFiles();

        MvcResult ingest = mvc.perform(upload("Asha Resume.pdf", ResumeFixtures.validPdf()).header("Authorization", bearer(token)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("VERIFIED"))
                .andExpect(jsonPath("$.launchToken").doesNotExist())
                .andReturn();
        JsonNode created = body(ingest);
        String id = created.get("resumeId").asText();
        assertThat(created.get("summary").get("technologies").toString()).contains("Java", "Spring Boot", "Kafka", "AWS");
        assertThat(created.get("summary").get("projects").toString()).contains("Ledger Reconciliation Service");
        assertThat(created.get("summary").get("yearsOfExperience").asInt()).isEqualTo(9);

        assertThat(storedFiles()).isEqualTo(before + 1);
        String key = jdbc.queryForObject("SELECT storage_key FROM resume WHERE id = ?", String.class, id);
        assertThat(key).matches("[0-9a-f-]{36}\\.pdf").doesNotContain("Asha");
        assertThat(Files.exists(STORAGE.resolve(key))).isTrue();
        assertThat(jdbc.queryForObject("SELECT scan_status FROM resume WHERE id = ?", String.class, id)).isEqualTo("VERIFIED");
        assertThat(jdbc.queryForObject("SELECT filename_hash FROM resume WHERE id = ?", String.class, id))
                .hasSize(64).doesNotContain("Asha");

        mvc.perform(get("/api/v1/resumes/" + id).header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("VERIFIED"))
                .andExpect(jsonPath("$.mimeType").value("application/pdf"));

        MvcResult started = mvc.perform(post("/api/v1/resumes/" + id + "/interview").header("Authorization", bearer(token)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.plan.questionIds").isNotEmpty())
                .andExpect(jsonPath("$.plan.followUps").isNotEmpty())
                .andReturn();
        JsonNode plan = body(started).get("plan");
        assertThat(plan.get("seniority").asText()).isEqualTo("SENIOR");
        assertThat(plan.get("questionIds").size()).isBetween(1, ResumeInterviewPlanner.QUESTION_COUNT);
        for (JsonNode questionId : plan.get("questionIds")) {
            assertThat(catalog.find(questionId.asText())).as(questionId.asText()).isPresent();
        }
        assertThat(plan.get("codingExerciseIds").size()).isGreaterThanOrEqualTo(1);
        assertThat(plan.get("followUps").toString()).contains("Ledger Reconciliation Service", "Northwind Payments");

        String interviewId = body(started).get("id").asText();
        mvc.perform(get("/api/v1/resume-interviews/" + interviewId).header("Authorization", bearer(token)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.resumeId").value(id));
        assertThat(jdbc.queryForObject("SELECT resume_id FROM resume_interview WHERE id = ?", String.class, interviewId))
                .isEqualTo(id);
    }

    @Test
    void a_valid_docx_is_verified_and_its_text_is_extracted_accurately() throws Exception {
        String token = signIn("docx");
        MvcResult ingest = mvc.perform(upload("cv.docx", ResumeFixtures.validDocx()).header("Authorization", bearer(token)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("VERIFIED"))
                .andReturn();
        JsonNode summary = body(ingest).get("summary");
        assertThat(summary.get("skills").toString()).contains("Java", "Kotlin", "Spring Boot", "Hibernate");
        assertThat(summary.get("experience").toString()).contains("Lead Engineer, Northwind Payments",
                "Moved the settlement pipeline to Kafka");
        assertThat(summary.get("education").toString()).contains("B.Tech Computer Science");
        String key = jdbc.queryForObject("SELECT storage_key FROM resume WHERE id = ?", String.class,
                body(ingest).get("resumeId").asText());
        assertThat(key).endsWith(".docx");
    }

    @Test
    void other_extensions_are_refused_at_once_and_nothing_is_stored() throws Exception {
        String token = signIn("ext");
        long before = storedFiles();
        for (String name : List.of("resume.doc", "resume.txt", "resume.rtf", "setup.exe", "bundle.zip", "resume.pdf.exe")) {
            mvc.perform(upload(name, ResumeFixtures.validPdf()).header("Authorization", bearer(token)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("UNSUPPORTED_FILE_TYPE"));
        }
        assertThat(storedFiles()).isEqualTo(before);
    }

    @Test
    void a_path_traversal_file_name_is_rejected_and_never_reaches_the_file_system() throws Exception {
        String token = signIn("trav");
        long before = storedFiles();
        mvc.perform(upload("../../malicious.pdf", ResumeFixtures.validPdf()).header("Authorization", bearer(token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_FILENAME"));
        assertThat(storedFiles()).isEqualTo(before);
        assertThat(Files.exists(Paths.get("malicious.pdf"))).isFalse();
        assertThat(Files.exists(STORAGE.resolveSibling("malicious.pdf"))).isFalse();
    }

    @Test
    void an_oversized_file_is_refused_with_413() throws Exception {
        String token = signIn("big");
        byte[] huge = new byte[5 * 1024 * 1024 + 1];
        System.arraycopy("%PDF-1.4".getBytes(), 0, huge, 0, 8);
        mvc.perform(upload("big.pdf", huge).header("Authorization", bearer(token)))
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.code").value("FILE_TOO_LARGE"));
    }

    @Test
    void hostile_files_with_a_pdf_or_docx_name_are_scanned_rejected_recorded_and_not_stored() throws Exception {
        String token = signIn("bad");
        long before = storedFiles();

        byte[] eicarPdf = concat(ResumeFixtures.validPdf(), "\n".getBytes(), SignatureMalwareScanner.eicarBytes());
        record Case(String name, byte[] data, String reason) {
        }
        List<Case> cases = List.of(
                new Case("resume.pdf", ResumeFixtures.fakeExecutable(), "not a real PDF"),
                new Case("resume.docx", ResumeFixtures.shellScript(), "not a real DOCX"),
                new Case("macro.docx", ResumeFixtures.docmRenamedToDocx(), "VBA macro"),
                new Case("js.pdf", ResumeFixtures.pdfWithCatalogEntry("OpenAction", ResumeFixtures.dictWithAction("JavaScript")),
                        "active content"),
                new Case("auto.pdf", ResumeFixtures.pdfWithCatalogEntry("OpenAction", ResumeFixtures.dictWithAction("GoTo")),
                        "/OpenAction"),
                new Case("xxe.docx", ResumeFixtures.docxWithXxe(), "DOCTYPE"),
                new Case("link.docx", ResumeFixtures.docxWithExternalRelationship(), "external relationship"),
                new Case("eicar.pdf", eicarPdf, "Malware detected"));

        for (Case c : cases) {
            MvcResult result = mvc.perform(upload(c.name(), c.data()).header("Authorization", bearer(token)))
                    .andExpect(status().isUnprocessableEntity())
                    .andExpect(jsonPath("$.code").value("SCAN_REJECTED"))
                    .andExpect(jsonPath("$.status").value("REJECTED"))
                    .andReturn();
            JsonNode rejected = body(result);
            assertThat(rejected.get("reason").asText()).as(c.name()).contains(c.reason());
            String id = rejected.get("resumeId").asText();
            assertThat(jdbc.queryForObject("SELECT scan_status FROM resume WHERE id = ?", String.class, id)).isEqualTo("REJECTED");
            assertThat(jdbc.queryForObject("SELECT storage_key FROM resume WHERE id = ?", String.class, id)).isNull();
            mvc.perform(get("/api/v1/resumes/" + id).header("Authorization", bearer(token)))
                    .andExpect(jsonPath("$.status").value("REJECTED"))
                    .andExpect(jsonPath("$.reason").isNotEmpty());
            mvc.perform(post("/api/v1/resumes/" + id + "/interview").header("Authorization", bearer(token)))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("RESUME_NOT_VERIFIED"));
        }
        assertThat(storedFiles()).isEqualTo(before);
    }

    @Test
    void a_pdf_with_no_readable_resume_text_is_rejected() throws Exception {
        String token = signIn("blank");
        byte[] blank = ResumeFixtures.pdf(List.of(" "), doc -> {
        });
        mvc.perform(upload("blank.pdf", blank).header("Authorization", bearer(token)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.reason").value("No readable resume text was found in the file."));
    }

    @Test
    void ingest_needs_a_sign_in_and_a_file() throws Exception {
        mvc.perform(upload("resume.pdf", ResumeFixtures.validPdf())).andExpect(status().isUnauthorized());
        String token = signIn("nofile");
        mvc.perform(multipart("/api/v1/resumes/ingest").header("Authorization", bearer(token)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("FILE_MISSING"));
    }

    @Test
    void a_learner_cannot_read_or_interview_from_another_learners_resume() throws Exception {
        String owner = signIn("owner");
        String other = signIn("other");
        String id = body(mvc.perform(upload("r.pdf", ResumeFixtures.validPdf()).header("Authorization", bearer(owner)))
                .andReturn()).get("resumeId").asText();
        mvc.perform(get("/api/v1/resumes/" + id).header("Authorization", bearer(other))).andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/resumes/" + id + "/interview").header("Authorization", bearer(other)))
                .andExpect(status().isNotFound());
    }

    // ---- external portal ----

    @Test
    void a_signed_portal_upload_is_verified_and_the_candidate_claims_it_with_the_launch_token_once() throws Exception {
        MvcResult ingest = mvc.perform(portalUpload("portal.pdf", ResumeFixtures.validPdf(), "cand-42"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("VERIFIED"))
                .andExpect(jsonPath("$.launchToken").isNotEmpty())
                .andReturn();
        JsonNode created = body(ingest);
        String launchToken = created.get("launchToken").asText();
        String id = created.get("resumeId").asText();
        assertThat(created.get("launchUrl").asText()).isEqualTo("https://codemaster.test/#/resume-interview?token=" + launchToken);
        assertThat(jdbc.queryForObject("SELECT candidate_ref FROM resume WHERE id = ?", String.class, id)).isEqualTo("cand-42");
        assertThat(jdbc.queryForObject("SELECT user_id FROM resume WHERE id = ?", Long.class, id)).isNull();
        assertThat(jdbc.queryForObject("SELECT launch_token_hash FROM resume WHERE id = ?", String.class, id))
                .isNotEqualTo(launchToken).hasSize(64);

        String candidate = signIn("candidate");
        mvc.perform(get("/api/v1/resumes/" + id).header("Authorization", bearer(candidate))).andExpect(status().isNotFound());
        mvc.perform(post("/api/v1/resumes/claim").header("Authorization", bearer(candidate))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"token\":\"" + launchToken + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.status").value("VERIFIED"));
        mvc.perform(post("/api/v1/resumes/" + id + "/interview").header("Authorization", bearer(candidate)))
                .andExpect(status().isCreated());

        String thief = signIn("thief");
        mvc.perform(post("/api/v1/resumes/claim").header("Authorization", bearer(thief))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"token\":\"" + launchToken + "\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LAUNCH_TOKEN_INVALID"));
    }

    @Test
    void a_portal_upload_that_fails_the_scan_returns_the_reason_and_no_token() throws Exception {
        mvc.perform(portalUpload("evil.pdf", ResumeFixtures.fakeExecutable(), "cand-7"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("SCAN_REJECTED"))
                .andExpect(jsonPath("$.launchToken").doesNotExist());
    }

    @Test
    void portal_requests_with_a_bad_key_signature_clock_or_file_hash_are_refused_and_never_fall_back_to_sign_in()
            throws Exception {
        byte[] pdf = ResumeFixtures.validPdf();
        String sha = ResumeService.sha256Hex(pdf);
        long now = Instant.now().getEpochSecond();

        mvc.perform(replaceHeader(portalUpload("a.pdf", pdf, "c1"), "X-Portal-Key", "wrong-key"))
                .andExpect(status().isUnauthorized());
        mvc.perform(replaceHeader(portalUpload("a.pdf", pdf, "c1"), "X-Portal-Signature", "00".repeat(32)))
                .andExpect(status().isUnauthorized());
        mvc.perform(portalUpload("a.pdf", pdf, "c1", now - 3600, sha, sha)).andExpect(status().isUnauthorized());
        // Signed for one file, sent with another: the hash header is signed, and the real hash must match it.
        byte[] other = ResumeFixtures.validDocx();
        String otherSha = ResumeService.sha256Hex(other);
        mvc.perform(portalUpload("a.docx", other, "c1", now, sha, sha)).andExpect(status().isUnauthorized());
        assertThat(otherSha).isNotEqualTo(sha);
        // Candidate references with odd characters are refused before anything else.
        mvc.perform(portalUpload("a.pdf", pdf, "c1; DROP TABLE resume")).andExpect(status().isUnauthorized());
    }

    @Test
    void a_captured_portal_request_cannot_be_replayed() throws Exception {
        byte[] pdf = ResumeFixtures.validPdf();
        String sha = ResumeService.sha256Hex(pdf);
        long now = Instant.now().getEpochSecond();
        mvc.perform(portalUpload("a.pdf", pdf, "replay-1", now, sha, sha)).andExpect(status().isCreated());
        mvc.perform(portalUpload("a.pdf", pdf, "replay-1", now, sha, sha)).andExpect(status().isUnauthorized());
    }

    @Test
    void the_portal_credential_works_on_the_ingest_path_only() throws Exception {
        String sha = ResumeService.sha256Hex(new byte[0]);
        long now = Instant.now().getEpochSecond();
        String signature = PortalAuthenticationFilter.sign(PORTAL_SECRET, String.valueOf(now), "c1", sha);
        for (String path : List.of("/api/v1/progress", "/api/v1/resumes/some-id", "/api/v1/questions/summaries")) {
            mvc.perform(get(path)
                            .header("X-Portal-Key", PORTAL_KEY).header("X-Portal-Timestamp", String.valueOf(now))
                            .header("X-Portal-Candidate", "c1").header("X-Portal-Content-Sha256", sha)
                            .header("X-Portal-Signature", signature))
                    .andExpect(status().isUnauthorized());
        }
    }

    @Test
    void the_resume_directory_is_not_reachable_over_http() throws Exception {
        String token = signIn("static");
        mvc.perform(get("/data/resumes/anything.pdf").header("Authorization", bearer(token)))
                .andExpect(status().isNotFound());
    }

    /** MockMvc adds a second value when a header is set twice, and the filter reads the first, so replace it. */
    private static MockHttpServletRequestBuilder replaceHeader(MockHttpServletRequestBuilder builder, String name, String value) {
        return builder.with(request -> {
            request.removeHeader(name);
            request.addHeader(name, value);
            return request;
        });
    }

    private static byte[] concat(byte[]... parts) {
        int total = 0;
        for (byte[] p : parts) {
            total += p.length;
        }
        byte[] out = new byte[total];
        int at = 0;
        for (byte[] p : parts) {
            System.arraycopy(p, 0, out, at, p.length);
            at += p.length;
        }
        return out;
    }
}
