package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.nimbusds.jose.crypto.MACVerifier;
import com.nimbusds.jwt.SignedJWT;
import java.time.Instant;
import java.util.Map;
import org.junit.jupiter.api.Test;

class SpringAuthTest {

    private static final Instant NOW = Instant.parse("2026-12-01T10:00:00Z");

    private static HttpCheck check(String basic, String subject, String token) {
        return new HttpCheck("get", "/api/v1/me", null, basic, subject, token, 200, Map.of(), false);
    }

    @Test
    void basicAuthIsTheBase64OfTheCredentialsLikeTheValidator() {
        // Same value as base64("admin:admin-pass") in scripts/validate-content.py.
        assertThat(SpringAuth.authorization(check("admin:admin-pass", null, null), NOW))
                .isEqualTo("Basic YWRtaW46YWRtaW4tcGFzcw==");
    }

    @Test
    void bearerTokenIsSentAsGiven() {
        assertThat(SpringAuth.authorization(check(null, null, "abc.def.ghi"), NOW)).isEqualTo("Bearer abc.def.ghi");
    }

    @Test
    void bearerSubjectIsAnHs256TokenForThatSubjectSignedWithTheStatementSecret() throws Exception {
        String header = SpringAuth.authorization(check(null, "alice", null), NOW);

        assertThat(header).startsWith("Bearer ");
        SignedJWT jwt = SignedJWT.parse(header.substring("Bearer ".length()));
        assertThat(jwt.verify(new MACVerifier(SpringAuth.TEST_SECRET))).isTrue();
        assertThat(jwt.getJWTClaimsSet().getSubject()).isEqualTo("alice");
        assertThat(jwt.getJWTClaimsSet().getIssueTime().toInstant()).isEqualTo(NOW);
        assertThat(jwt.getJWTClaimsSet().getExpirationTime().toInstant())
                .isEqualTo(NOW.plusSeconds(SpringAuth.TOKEN_SECONDS));
    }

    @Test
    void aCheckWithoutCredentialsSendsNoHeader() {
        assertThat(SpringAuth.authorization(check(null, null, null), NOW)).isNull();
    }

    @Test
    void twoCredentialKindsOnOneCheckAreRejected() {
        assertThatThrownBy(() -> SpringAuth.authorization(check("a:b", "alice", null), NOW))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void requestKeepsTheMethodInUpperCaseAndTheBody() {
        HttpCheck post = new HttpCheck("post", "/api/v1/notes", "{\"title\":\"x\"}", null, null, null, 201,
                Map.of(), false);

        HttpRequest request = post.request(NOW);

        assertThat(request.method()).isEqualTo("POST");
        assertThat(request.body()).isEqualTo("{\"title\":\"x\"}");
        assertThat(request.authorization()).isNull();
    }
}
