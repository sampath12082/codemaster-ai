package com.codemaster.runner;

import java.util.List;

/**
 * Everything the runner needs to grade one Spring submission: the learner's full Java file, the requests
 * the container executes, and the expectations the server compares with the observed responses.
 *
 * @param image        pinned runner image built by tools/spring-runner (offline, with its dependencies)
 * @param code         the learner's Java file
 * @param requests     requests to execute, in order; sent to the container
 * @param expectations one expectation per request, in the same order; kept on the server
 * @param limits       resource limits for the run
 */
public record SpringExecutionSpec(String image, String code, List<HttpRequest> requests,
                                  List<HttpExpectation> expectations, Limits limits) {

    public SpringExecutionSpec {
        if (image == null || image.isBlank()) {
            throw new IllegalArgumentException("image is required");
        }
        if (code == null) {
            throw new IllegalArgumentException("code is required");
        }
        if (requests == null || requests.isEmpty()) {
            throw new IllegalArgumentException("at least one request is required");
        }
        if (expectations == null || expectations.size() != requests.size()) {
            throw new IllegalArgumentException("each request needs exactly one expectation");
        }
        if (limits == null) {
            throw new IllegalArgumentException("limits are required");
        }
        requests = List.copyOf(requests);
        expectations = List.copyOf(expectations);
    }
}
