package com.codemaster.resume;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Service-to-service sign-in for the external resume portal, on the ingest path only.
 *
 * <p>The portal sends {@code X-Portal-Key} (a key id), {@code X-Portal-Timestamp} (epoch seconds),
 * {@code X-Portal-Candidate} (its own id for the candidate), {@code X-Portal-Content-Sha256} (hex SHA-256 of the file)
 * and {@code X-Portal-Signature}: hex HMAC-SHA256, with the shared secret, of {@code timestamp \n candidate \n sha256}.
 * The signature therefore covers the file (the endpoint checks the real hash matches), and a captured request cannot
 * be replayed after the clock window or twice inside it. A request that carries the key header and fails any check is
 * answered 401 here and never falls back to the learner sign-in.
 */
public class PortalAuthenticationFilter extends OncePerRequestFilter {

    public static final String PATH = "/api/v1/resumes/ingest";
    static final Duration SKEW = Duration.ofMinutes(5);

    private static final Pattern CANDIDATE = Pattern.compile("[A-Za-z0-9._@:\\-]{1,100}");
    private static final Pattern SHA256 = Pattern.compile("[0-9a-fA-F]{64}");

    /** The signed-in portal. It has one authority and is never accepted outside the ingest path. */
    public static final class PortalAuthentication extends AbstractAuthenticationToken {
        private final String candidateRef;
        private final String contentSha256;

        PortalAuthentication(String candidateRef, String contentSha256) {
            super(List.of(new SimpleGrantedAuthority("ROLE_PORTAL")));
            this.candidateRef = candidateRef;
            this.contentSha256 = contentSha256.toLowerCase(java.util.Locale.ROOT);
            setAuthenticated(true);
        }

        public String candidateRef() {
            return candidateRef;
        }

        public String contentSha256() {
            return contentSha256;
        }

        @Override
        public Object getCredentials() {
            return "";
        }

        @Override
        public Object getPrincipal() {
            return "portal";
        }
    }

    private final ResumeProperties properties;
    private final Clock clock;
    private final Map<String, Instant> seen = new ConcurrentHashMap<>();

    public PortalAuthenticationFilter(ResumeProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !"POST".equals(request.getMethod())
                || !(request.getContextPath() + PATH).equals(request.getRequestURI())
                || request.getHeader("X-Portal-Key") == null;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        PortalAuthentication authentication = authenticate(request);
        if (authentication == null) {
            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.getWriter().write("{\"error\":\"Portal authentication failed.\",\"code\":\"PORTAL_AUTH_FAILED\"}");
            return;
        }
        SecurityContextHolder.getContext().setAuthentication(authentication);
        chain.doFilter(request, response);
    }

    private PortalAuthentication authenticate(HttpServletRequest request) {
        if (!properties.portalEnabled()) {
            return null;
        }
        String key = request.getHeader("X-Portal-Key");
        String timestamp = request.getHeader("X-Portal-Timestamp");
        String candidate = request.getHeader("X-Portal-Candidate");
        String sha = request.getHeader("X-Portal-Content-Sha256");
        String signature = request.getHeader("X-Portal-Signature");
        if (key == null || timestamp == null || candidate == null || sha == null || signature == null
                || !CANDIDATE.matcher(candidate).matches() || !SHA256.matcher(sha).matches()) {
            return null;
        }
        if (!constantTimeEquals(key, properties.portalApiKey())) {
            return null;
        }
        Instant now = clock.instant();
        long epoch;
        try {
            epoch = Long.parseLong(timestamp.strip());
        } catch (NumberFormatException e) {
            return null;
        }
        if (Duration.between(Instant.ofEpochSecond(epoch), now).abs().compareTo(SKEW) > 0) {
            return null;
        }
        String expected = sign(properties.portalHmacSecret(), timestamp.strip(), candidate, sha.toLowerCase(java.util.Locale.ROOT));
        if (!constantTimeEquals(expected, signature.strip().toLowerCase(java.util.Locale.ROOT))) {
            return null;
        }
        if (!firstUse(expected, now)) {
            return null;
        }
        return new PortalAuthentication(candidate, sha);
    }

    /** Records the signature; false if it was already used inside the clock window. */
    private boolean firstUse(String signature, Instant now) {
        seen.values().removeIf(expiry -> expiry.isBefore(now));
        return seen.putIfAbsent(signature, now.plus(SKEW).plus(SKEW)) == null;
    }

    /** The signature a portal must send. Public so that tests and the portal's own client can share one definition. */
    public static String sign(String secret, String timestamp, String candidate, String contentSha256) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String message = timestamp + "\n" + candidate + "\n" + contentSha256;
            return HexFormat.of().formatHex(mac.doFinal(message.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(a.getBytes(StandardCharsets.UTF_8), b.getBytes(StandardCharsets.UTF_8));
    }
}
