package com.codemaster.runner;

import java.util.Set;

/**
 * One request a learner's container executes. This is the only part of a Spring check that enters the
 * container: no expected status, JSON or reference solution.
 *
 * @param method        GET, POST, PUT or DELETE
 * @param path          absolute path, with an optional query string
 * @param authorization full Authorization header value, or null for none
 * @param body          JSON body sent with application/json, or null for none
 */
public record HttpRequest(String method, String path, String authorization, String body) {

    private static final Set<String> METHODS = Set.of("GET", "POST", "PUT", "DELETE");

    public HttpRequest {
        if (method == null || !METHODS.contains(method)) {
            throw new IllegalArgumentException("method must be one of " + METHODS);
        }
        if (path == null || !path.startsWith("/")) {
            throw new IllegalArgumentException("path must start with /");
        }
    }
}
