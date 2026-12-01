package com.codemaster.runner;

import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * One check from a spring-mockmvc item, as stored on the server. It holds the expected values, so it must
 * never be sent to a learner. Only {@link #request} and {@link #expectation} leave it: the request goes into
 * the learner's container and the expectation stays on the host.
 *
 * <p>The fields mirror the content keys: method, path, body, basic_auth, bearer_subject, bearer_token,
 * expect_status, expect_json and hidden. At most one of basic_auth, bearer_subject and bearer_token is set,
 * as in scripts/validate-content.py.
 */
public record HttpCheck(String method, String path, String body, String basicAuth, String bearerSubject,
                        String bearerToken, int expectStatus, Map<String, Object> expectJson, boolean hidden) {

    public HttpCheck {
        method = method == null ? null : method.toUpperCase(Locale.ROOT);
        expectJson = expectJson == null ? Map.of() : Collections.unmodifiableMap(new LinkedHashMap<>(expectJson));
    }

    /** The request the container executes. Tokens are issued now, so they are valid for this run. */
    public HttpRequest request(Instant now) {
        return new HttpRequest(method, path, SpringAuth.authorization(this, now), body);
    }

    /** The expectation the server keeps. */
    public HttpExpectation expectation() {
        return new HttpExpectation(expectStatus, expectJson);
    }
}
