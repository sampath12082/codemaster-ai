package com.codemaster.security;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.oauth2.server.resource.web.BearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.DefaultBearerTokenResolver;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;
import com.codemaster.resume.PortalAuthenticationFilter;
import com.codemaster.resume.ResumeProperties;
import com.nimbusds.jose.jwk.source.ImmutableSecret;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    static final int MIN_SECRET_BYTES = 32;

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, ResumeProperties resumeProperties, Clock clock) throws Exception {
        http.csrf(csrf -> csrf.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/", "/index.html", "/app.js", "/editor-indent.js", "/app.css", "/favicon.ico").permitAll()
                .requestMatchers("/api/v1/auth/**", "/actuator/health").permitAll()
                // The portal's signed request is accepted on the ingest path only (see PortalAuthenticationFilter).
                .requestMatchers(PortalAuthenticationFilter.PATH).authenticated()
                .anyRequest().authenticated())
            .addFilterBefore(new PortalAuthenticationFilter(resumeProperties, clock), BearerTokenAuthenticationFilter.class)
            .oauth2ResourceServer(oauth -> oauth
                .bearerTokenResolver(tokensOutsideSignIn())
                .jwt(Customizer.withDefaults()));
        return http.build();
    }

    /**
     * Sign-in endpoints ignore any access token sent with the request. Otherwise a browser still holding an expired
     * token is answered with 401 before the password is looked at, and its owner cannot sign in again.
     */
    static BearerTokenResolver tokensOutsideSignIn() {
        DefaultBearerTokenResolver standard = new DefaultBearerTokenResolver();
        return request -> request.getRequestURI().startsWith(request.getContextPath() + "/api/v1/auth/")
                ? null
                : standard.resolve(request);
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    @Bean
    JwtEncoder jwtEncoder(@Value("${codemaster.security.jwt-secret:}") String secret) {
        byte[] key = requireSecret(secret);
        return new NimbusJwtEncoder(new ImmutableSecret<>(new SecretKeySpec(key, "HmacSHA256")));
    }

    @Bean
    JwtDecoder jwtDecoder(@Value("${codemaster.security.jwt-secret:}") String secret) {
        byte[] key = requireSecret(secret);
        return NimbusJwtDecoder.withSecretKey(new SecretKeySpec(key, "HmacSHA256"))
                .macAlgorithm(MacAlgorithm.HS256)
                .build();
    }

    static byte[] requireSecret(String secret) {
        byte[] bytes = secret == null ? new byte[0] : secret.getBytes(StandardCharsets.UTF_8);
        if (bytes.length < MIN_SECRET_BYTES) {
            throw new IllegalStateException(
                    "codemaster.security.jwt-secret (env JWT_SECRET) must be at least " + MIN_SECRET_BYTES + " bytes");
        }
        return bytes;
    }
}
