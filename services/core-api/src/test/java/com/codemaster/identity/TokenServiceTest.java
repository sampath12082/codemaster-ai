package com.codemaster.identity;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import com.nimbusds.jose.jwk.source.ImmutableSecret;

class TokenServiceTest {

    // Real time, because the decoder checks expiry against the real clock. A fixed date would expire.
    private static final Instant NOW = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
    private static final String SECRET = "unit-test-secret-0123456789abcdef-xyz";

    @Test
    void issuedTokenDecodesToTheUserIdWithTheRightExpiry() throws Exception {
        var key = new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
        var encoder = new NimbusJwtEncoder(new ImmutableSecret<>(key));
        JwtDecoder decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        var tokens = new TokenService(encoder, Clock.fixed(NOW, ZoneOffset.UTC));
        AppUser user = new AppUser("alice@example.com", "Alice", "hash", NOW);
        setId(user, 42L);

        Jwt jwt = decoder.decode(tokens.issue(user));

        assertThat(jwt.getSubject()).isEqualTo("42");
        assertThat(jwt.getClaimAsString("email")).isEqualTo("alice@example.com");
        assertThat(jwt.getExpiresAt()).isEqualTo(NOW.plus(TokenService.LIFETIME));
    }

    private static void setId(AppUser user, Long id) throws Exception {
        var field = AppUser.class.getDeclaredField("id");
        field.setAccessible(true);
        field.set(user, id);
    }
}
