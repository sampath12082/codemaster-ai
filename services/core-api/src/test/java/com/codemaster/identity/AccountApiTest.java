package com.codemaster.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.sql.Timestamp;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** The account page's endpoints on the real schema (H2 in SQL Server mode). */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:account;MODE=MSSQLServer",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=validate",
        "codemaster.security.jwt-secret=integration-test-secret-0123456789-abcdef"
})
class AccountApiTest {

    private static final String PASSWORD = "correct horse battery";
    private static final String NEW_PASSWORD = "a brand new passphrase";
    private static final String CHROME_WINDOWS =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
    private static final String SAFARI_IPHONE =
            "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

    record Session(String token, String refresh) {
    }

    @Autowired
    private MockMvc mvc;
    @Autowired
    private JdbcTemplate jdbc;
    @Autowired
    private ObjectMapper json;

    private String email;
    private Session session;

    @BeforeEach
    void registerAUser() throws Exception {
        email = "acct" + System.nanoTime() + "@example.com";
        register(email);
        session = login(email, PASSWORD, CHROME_WINDOWS);
    }

    private void register(String address) throws Exception {
        mvc.perform(post("/api/v1/auth/register").contentType("application/json")
                        .content("{\"email\":\"" + address + "\",\"displayName\":\"Ada\",\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isCreated());
    }

    private Session login(String address, String password, String userAgent) throws Exception {
        var res = mvc.perform(post("/api/v1/auth/login").contentType("application/json")
                        .header("User-Agent", userAgent)
                        .content("{\"email\":\"" + address + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk()).andReturn().getResponse();
        JsonNode body = json.readTree(res.getContentAsString());
        return new Session(body.get("token").asText(), body.get("refreshToken").asText());
    }

    private int loginStatus(String address, String password) throws Exception {
        return mvc.perform(post("/api/v1/auth/login").contentType("application/json")
                        .content("{\"email\":\"" + address + "\",\"password\":\"" + password + "\"}"))
                .andReturn().getResponse().getStatus();
    }

    private int refreshStatus(String refreshToken) throws Exception {
        return mvc.perform(post("/api/v1/auth/refresh").contentType("application/json")
                        .content("{\"refreshToken\":\"" + refreshToken + "\"}"))
                .andReturn().getResponse().getStatus();
    }

    private MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request, Session who) {
        return request.header("Authorization", "Bearer " + who.token()).contentType("application/json");
    }

    private long userId() {
        return jdbc.queryForObject("SELECT id FROM app_user WHERE email = ?", Long.class, email);
    }

    private int changePassword(Session who, String current, String next, String refresh) throws Exception {
        String body = "{\"currentPassword\":\"" + current + "\",\"newPassword\":\"" + next + "\",\"refreshToken\":"
                + (refresh == null ? "null" : "\"" + refresh + "\"") + "}";
        return mvc.perform(as(post("/api/v1/account/change-password"), who).content(body))
                .andReturn().getResponse().getStatus();
    }

    @Test
    void everyAccountRouteNeedsASignIn() throws Exception {
        mvc.perform(get("/api/v1/account")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/v1/account/display-name").contentType("application/json").content("{\"displayName\":\"X\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/account/change-password").contentType("application/json").content("{}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/account/sign-out-everywhere")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/account/sign-ins")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/v1/account").contentType("application/json").content("{\"password\":\"x\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/account/export")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/account").header("Authorization", "Bearer not-a-token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void theProfileShowsTheAccountAndNeverAHashOrToken() throws Exception {
        String body = mvc.perform(as(get("/api/v1/account"), session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.displayName").value("Ada"))
                .andExpect(jsonPath("$.createdAt").exists())
                .andExpect(jsonPath("$.activeSessions").value(1))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("passwordHash").doesNotContain("$2a$").doesNotContain(session.refresh());
    }

    @Test
    void theSessionCountFollowsSignIns() throws Exception {
        login(email, PASSWORD, SAFARI_IPHONE);
        mvc.perform(as(get("/api/v1/account"), session)).andExpect(jsonPath("$.activeSessions").value(2));
    }

    @Test
    void aDisplayNameCanBeChangedAndTrimmed() throws Exception {
        mvc.perform(as(put("/api/v1/account/display-name"), session).content("{\"displayName\":\"  Grace Hopper  \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("Grace Hopper"));
        mvc.perform(as(get("/api/v1/account"), session)).andExpect(jsonPath("$.displayName").value("Grace Hopper"));
    }

    @Test
    void aBlankOrTooLongDisplayNameIsRefused() throws Exception {
        mvc.perform(as(put("/api/v1/account/display-name"), session).content("{\"displayName\":\"   \"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(as(put("/api/v1/account/display-name"), session).content("{\"displayName\":null}"))
                .andExpect(status().isBadRequest());
        mvc.perform(as(put("/api/v1/account/display-name"), session)
                        .content("{\"displayName\":\"" + "x".repeat(101) + "\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(as(get("/api/v1/account"), session)).andExpect(jsonPath("$.displayName").value("Ada"));
    }

    @Test
    void changingThePasswordEndsOtherSessionsAndKeepsThisOne() throws Exception {
        Session phone = login(email, PASSWORD, SAFARI_IPHONE);

        assertThat(changePassword(session, PASSWORD, NEW_PASSWORD, session.refresh())).isEqualTo(204);

        assertThat(refreshStatus(phone.refresh())).isEqualTo(401);
        assertThat(loginStatus(email, NEW_PASSWORD)).isEqualTo(200);
        assertThat(loginStatus(email, PASSWORD)).isEqualTo(401);
        // The session that changed the password still renews.
        assertThat(refreshStatus(session.refresh())).isEqualTo(200);
    }

    @Test
    void withoutThisSessionsRefreshTokenEverySessionEnds() throws Exception {
        assertThat(changePassword(session, PASSWORD, NEW_PASSWORD, null)).isEqualTo(204);
        assertThat(refreshStatus(session.refresh())).isEqualTo(401);
    }

    @Test
    void someoneElsesRefreshTokenCannotBeUsedToKeepASession() throws Exception {
        String other = "other" + System.nanoTime() + "@example.com";
        register(other);
        Session stranger = login(other, PASSWORD, CHROME_WINDOWS);

        assertThat(changePassword(session, PASSWORD, NEW_PASSWORD, stranger.refresh())).isEqualTo(204);

        assertThat(refreshStatus(session.refresh())).isEqualTo(401);
        assertThat(refreshStatus(stranger.refresh())).isEqualTo(200);
    }

    @Test
    void aWrongCurrentPasswordChangesNothing() throws Exception {
        Session phone = login(email, PASSWORD, SAFARI_IPHONE);

        mvc.perform(as(post("/api/v1/account/change-password"), session)
                        .content("{\"currentPassword\":\"not my password\",\"newPassword\":\"" + NEW_PASSWORD + "\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PASSWORD_WRONG"));

        assertThat(loginStatus(email, PASSWORD)).isEqualTo(200);
        assertThat(refreshStatus(phone.refresh())).isEqualTo(200);
    }

    @Test
    void theNewPasswordFollowsThePasswordPolicy() throws Exception {
        assertThat(changePassword(session, PASSWORD, "short", session.refresh())).isEqualTo(400);
        assertThat(changePassword(session, PASSWORD, "x".repeat(73), session.refresh())).isEqualTo(400);
        assertThat(changePassword(session, PASSWORD, PASSWORD, session.refresh())).isEqualTo(400);
        assertThat(loginStatus(email, PASSWORD)).isEqualTo(200);
    }

    @Test
    void signingOutEverywhereRevokesEveryRefreshToken() throws Exception {
        Session phone = login(email, PASSWORD, SAFARI_IPHONE);

        mvc.perform(as(post("/api/v1/account/sign-out-everywhere"), session)).andExpect(status().isNoContent());

        assertThat(refreshStatus(session.refresh())).isEqualTo(401);
        assertThat(refreshStatus(phone.refresh())).isEqualTo(401);
        assertThat(loginStatus(email, PASSWORD)).isEqualTo(200);
    }

    @Test
    void signInActivityKeepsASummaryNotTheRawAgent() throws Exception {
        login(email, PASSWORD, SAFARI_IPHONE);

        String body = mvc.perform(as(get("/api/v1/account/sign-ins"), session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].device").value("Safari on iOS"))
                .andExpect(jsonPath("$[1].device").value("Chrome on Windows"))
                .andExpect(jsonPath("$[0].at").exists())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("Mozilla").doesNotContain("AppleWebKit");
        assertThat(jdbc.queryForList("SELECT device FROM login_activity WHERE user_id = ?", String.class, userId()))
                .allMatch(d -> d.length() < 40);
    }

    @Test
    void onlyTheLastTenSignInsAreKept() throws Exception {
        for (int i = 0; i < 12; i++) {
            login(email, PASSWORD, i % 2 == 0 ? SAFARI_IPHONE : CHROME_WINDOWS);
        }

        mvc.perform(as(get("/api/v1/account/sign-ins"), session)).andExpect(jsonPath("$.length()").value(10));
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM login_activity WHERE user_id = ?", Integer.class, userId()))
                .isEqualTo(10);
    }

    @Test
    void aFailedSignInIsNotRecorded() throws Exception {
        loginStatus(email, "wrong password here");
        mvc.perform(as(get("/api/v1/account/sign-ins"), session)).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void theExportHoldsTheLearnersOwnDataOnly() throws Exception {
        long me = userId();
        jdbc.update("INSERT INTO progress_event (user_id, event_type, question_id, skill_id, difficulty, occurred_at) "
                + "VALUES (?, 'SUBMISSION_PASSED', 'java-001', 'java.basics', 'EASY', ?)",
                String.valueOf(me), Timestamp.from(Instant.parse("2026-01-02T03:04:05Z")));
        jdbc.update("INSERT INTO written_answer (user_id, question_id, body, submitted_at, verdict) "
                + "VALUES (?, 'sd-001', 'my essay', ?, 'MET')",
                String.valueOf(me), Timestamp.from(Instant.parse("2026-01-02T03:05:00Z")));
        jdbc.update("INSERT INTO progress_event (user_id, event_type, question_id, occurred_at) "
                + "VALUES ('999999', 'ATTEMPT_STARTED', 'someone-else', ?)", Timestamp.from(Instant.now()));

        String body = mvc.perform(as(get("/api/v1/account/export"), session))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition", "attachment; filename=\"codemaster-my-data.json\""))
                .andExpect(jsonPath("$.account.email").value(email))
                .andExpect(jsonPath("$.progressEvents.length()").value(1))
                .andExpect(jsonPath("$.progressEvents[0].questionId").value("java-001"))
                .andExpect(jsonPath("$.progressEvents[0].eventType").value("SUBMISSION_PASSED"))
                .andExpect(jsonPath("$.writtenAnswers.length()").value(1))
                .andExpect(jsonPath("$.writtenAnswers[0].body").value("my essay"))
                .andExpect(jsonPath("$.signIns.length()").value(1))
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("someone-else").doesNotContain("passwordHash").doesNotContain("$2a$")
                .doesNotContain(session.refresh()).doesNotContain(session.token());
    }

    @Test
    void deletingNeedsThePasswordAndRemovesEverything() throws Exception {
        long me = userId();
        String other = "keeper" + System.nanoTime() + "@example.com";
        register(other);
        long keeper = jdbc.queryForObject("SELECT id FROM app_user WHERE email = ?", Long.class, other);
        Session keeperSession = login(other, PASSWORD, CHROME_WINDOWS);
        for (long id : new long[] {me, keeper}) {
            jdbc.update("INSERT INTO progress_event (user_id, event_type, question_id, occurred_at) "
                    + "VALUES (?, 'ATTEMPT_STARTED', 'q-1', ?)", String.valueOf(id), Timestamp.from(Instant.now()));
            jdbc.update("INSERT INTO written_answer (user_id, question_id, body, submitted_at) VALUES (?, 'q-1', 'b', ?)",
                    String.valueOf(id), Timestamp.from(Instant.now()));
            jdbc.update("INSERT INTO password_reset_token (user_id, token_hash, created_at, expires_at) "
                    + "VALUES (?, ?, ?, ?)", id, "hash-" + id, Timestamp.from(Instant.now()),
                    Timestamp.from(Instant.now().plusSeconds(3600)));
        }

        mvc.perform(as(delete("/api/v1/account"), session).content("{\"password\":\"not my password\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("PASSWORD_WRONG"));
        mvc.perform(as(delete("/api/v1/account"), session).content("{}")).andExpect(status().isForbidden());
        assertThat(loginStatus(email, PASSWORD)).isEqualTo(200);

        mvc.perform(as(delete("/api/v1/account"), session).content("{\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isNoContent());

        assertThat(count("app_user", "id", me)).isZero();
        assertThat(count("refresh_token", "user_id", me)).isZero();
        assertThat(count("login_activity", "user_id", me)).isZero();
        assertThat(count("password_reset_token", "user_id", me)).isZero();
        assertThat(count("progress_event", "user_id", String.valueOf(me))).isZero();
        assertThat(count("written_answer", "user_id", String.valueOf(me))).isZero();
        assertThat(loginStatus(email, PASSWORD)).isEqualTo(401);
        assertThat(refreshStatus(session.refresh())).isEqualTo(401);
        // A token that is still within its lifetime no longer opens anything.
        mvc.perform(as(get("/api/v1/account"), session)).andExpect(status().isUnauthorized());

        // Another learner is untouched.
        assertThat(count("app_user", "id", keeper)).isEqualTo(1);
        assertThat(count("progress_event", "user_id", String.valueOf(keeper))).isEqualTo(1);
        assertThat(count("written_answer", "user_id", String.valueOf(keeper))).isEqualTo(1);
        assertThat(count("password_reset_token", "user_id", keeper)).isEqualTo(1);
        mvc.perform(as(get("/api/v1/account"), keeperSession)).andExpect(status().isOk());
    }

    @Test
    void passwordGuessesOnSensitiveRoutesAreRateLimited() throws Exception {
        String wrong = "{\"currentPassword\":\"nope nope nope\",\"newPassword\":\"" + NEW_PASSWORD + "\"}";
        for (int i = 0; i < SensitiveActionLimiter.MAX_ATTEMPTS; i++) {
            mvc.perform(as(post("/api/v1/account/change-password"), session).content(wrong))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(as(post("/api/v1/account/change-password"), session).content(wrong))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"));
        // Even the right password is refused while the limit holds, and the account is untouched.
        assertThat(changePassword(session, PASSWORD, NEW_PASSWORD, session.refresh())).isEqualTo(429);
        assertThat(loginStatus(email, PASSWORD)).isEqualTo(200);
    }

    @Test
    void deletingAndExportingAreRateLimitedToo() throws Exception {
        for (int i = 0; i < SensitiveActionLimiter.MAX_ATTEMPTS; i++) {
            mvc.perform(as(delete("/api/v1/account"), session).content("{\"password\":\"nope nope nope\"}"))
                    .andExpect(status().isForbidden());
            mvc.perform(as(get("/api/v1/account/export"), session)).andExpect(status().isOk());
            mvc.perform(as(post("/api/v1/account/sign-out-everywhere"), session)).andExpect(status().isNoContent());
        }
        mvc.perform(as(delete("/api/v1/account"), session).content("{\"password\":\"" + PASSWORD + "\"}"))
                .andExpect(status().isTooManyRequests());
        mvc.perform(as(get("/api/v1/account/export"), session)).andExpect(status().isTooManyRequests());
        mvc.perform(as(post("/api/v1/account/sign-out-everywhere"), session)).andExpect(status().isTooManyRequests());
        assertThat(count("app_user", "id", userId())).isEqualTo(1);
    }

    private int count(String table, String column, Object value) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM " + table + " WHERE " + column + " = ?", Integer.class, value);
    }
}
