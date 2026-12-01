package com.codemaster.runner;

import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;

/**
 * Builds the Authorization header for a check, with the same rules as the content validator:
 * basic_auth becomes "Basic base64(credentials)", bearer_token is sent as given, and bearer_subject becomes
 * a bearer token that is an HS256 JWT for that subject, valid for one hour, signed with the secret the
 * spring-010 statement tells learners to use.
 */
public final class SpringAuth {

    /** The shared HS256 secret from the spring-010 statement. Used only to issue the check's own tokens. */
    static final String TEST_SECRET = "codemaster-test-secret-0123456789abcdef";
    static final long TOKEN_SECONDS = 3600;

    private SpringAuth() {
    }

    /** The header value, or null when the check sends no credentials. */
    public static String authorization(HttpCheck check, Instant now) {
        int sources = 0;
        sources += check.basicAuth() == null ? 0 : 1;
        sources += check.bearerSubject() == null ? 0 : 1;
        sources += check.bearerToken() == null ? 0 : 1;
        if (sources > 1) {
            throw new IllegalStateException("a check may set only one of basic_auth, bearer_subject, bearer_token");
        }
        if (check.basicAuth() != null) {
            return "Basic " + Base64.getEncoder().encodeToString(check.basicAuth().getBytes(StandardCharsets.UTF_8));
        }
        if (check.bearerSubject() != null) {
            return "Bearer " + issue(check.bearerSubject(), now);
        }
        if (check.bearerToken() != null) {
            return "Bearer " + check.bearerToken();
        }
        return null;
    }

    static String issue(String subject, Instant now) {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(subject)
                .issueTime(Date.from(now))
                .expirationTime(Date.from(now.plusSeconds(TOKEN_SECONDS)))
                .build();
        SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256), claims);
        try {
            jwt.sign(new MACSigner(TEST_SECRET));
        } catch (JOSEException e) {
            throw new IllegalStateException("could not sign the test token", e);
        }
        return jwt.serialize();
    }
}
