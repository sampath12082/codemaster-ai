package com.codemaster.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

/** The whole flow on the real schema: ask for a link, choose a new password, sign in with it. */
@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:reset;MODE=MSSQLServer",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=validate",
        "codemaster.security.jwt-secret=integration-test-secret-0123456789-abcdef",
        "codemaster.public-url=https://learn.example.com/"
})
class PasswordResetApiTest {

    record Sent(String to, String link) {
    }

    static final List<Sent> SENT = new ArrayList<>();

    @TestConfiguration
    static class CapturingMail {
        @Bean
        @Primary
        ResetMailer capturingMailer() {
            return (to, link) -> SENT.add(new Sent(to, link));
        }
    }

    private static final String OLD = "correct horse battery";
    private static final String NEW = "a brand new passphrase";

    @Autowired
    private MockMvc mvc;

    private String email;

    @BeforeEach
    void registerAUser() throws Exception {
        SENT.clear();
        email = "reset" + System.nanoTime() + "@example.com";
        mvc.perform(post("/api/v1/auth/register").contentType("application/json")
                        .content("{\"email\":\"" + email + "\",\"displayName\":\"Reset\",\"password\":\"" + OLD + "\"}"))
                .andExpect(status().isCreated());
    }

    private void forgot(String address) throws Exception {
        mvc.perform(post("/api/v1/auth/forgot-password").contentType("application/json")
                        .content("{\"email\":\"" + address + "\"}"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.message").value("If that address has an account, a reset link is on its way."));
    }

    private String tokenOf(Sent sent) {
        assertThat(sent.link()).startsWith("https://learn.example.com/#/reset-password?token=");
        return sent.link().substring(sent.link().indexOf("token=") + 6);
    }

    private int reset(String token, String password) throws Exception {
        return mvc.perform(post("/api/v1/auth/reset-password").contentType("application/json")
                        .content("{\"token\":\"" + token + "\",\"password\":\"" + password + "\"}"))
                .andReturn().getResponse().getStatus();
    }

    private int login(String password) throws Exception {
        return mvc.perform(post("/api/v1/auth/login").contentType("application/json")
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
                .andReturn().getResponse().getStatus();
    }

    @Test
    void aLinkSetsANewPasswordOnce() throws Exception {
        forgot(email);
        assertThat(SENT).hasSize(1);
        assertThat(SENT.get(0).to()).isEqualTo(email);
        String token = tokenOf(SENT.get(0));

        assertThat(reset(token, NEW)).isEqualTo(204);

        assertThat(login(NEW)).isEqualTo(200);
        assertThat(login(OLD)).isEqualTo(401);
        assertThat(reset(token, "yet another passphrase")).isEqualTo(400);
        assertThat(login(NEW)).isEqualTo(200);
    }

    @Test
    void anUnknownAddressGetsTheSameAnswerAndNoEmail() throws Exception {
        forgot("nobody" + System.nanoTime() + "@example.com");
        forgot("not an address");

        assertThat(SENT).isEmpty();
    }

    @Test
    void aWrongLinkIsRefusedWithAStableCode() throws Exception {
        mvc.perform(post("/api/v1/auth/reset-password").contentType("application/json")
                        .content("{\"token\":\"not-a-real-token\",\"password\":\"" + NEW + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("RESET_TOKEN_INVALID"));
    }

    @Test
    void aTooShortPasswordIsRefusedAndKeepsTheLinkUsable() throws Exception {
        forgot(email);
        String token = tokenOf(SENT.get(0));

        mvc.perform(post("/api/v1/auth/reset-password").contentType("application/json")
                        .content("{\"token\":\"" + token + "\",\"password\":\"short\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("PASSWORD_INVALID"));

        assertThat(reset(token, NEW)).isEqualTo(204);
    }

    @Test
    void askingAgainRetiresTheEarlierLink() throws Exception {
        forgot(email);
        forgot(email);
        assertThat(SENT).hasSize(2);

        assertThat(reset(tokenOf(SENT.get(0)), NEW)).isEqualTo(400);
        assertThat(reset(tokenOf(SENT.get(1)), NEW)).isEqualTo(204);
    }

    @Test
    void anAccountIsSentAtMostThreeLinksAnHour() throws Exception {
        for (int i = 0; i < 5; i++) {
            forgot(email);
        }

        assertThat(SENT).hasSize(PasswordResetService.MAX_REQUESTS_PER_HOUR);
    }

    @Test
    void choosingANewPasswordEndsEverySignIn() throws Exception {
        String refresh = mvc.perform(post("/api/v1/auth/login").contentType("application/json")
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + OLD + "\"}"))
                .andReturn().getResponse().getContentAsString();
        String refreshToken = refresh.replaceAll(".*\"refreshToken\":\"([^\"]+)\".*", "$1");
        forgot(email);

        assertThat(reset(tokenOf(SENT.get(0)), NEW)).isEqualTo(204);

        mvc.perform(post("/api/v1/auth/refresh").contentType("application/json")
                        .content("{\"refreshToken\":\"" + refreshToken + "\"}"))
                .andExpect(status().isUnauthorized());
    }
}
