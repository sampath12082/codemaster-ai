package com.codemaster.runner;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * What the server expects one request to return. Stays on the server; it is compared with what the
 * learner's container reported.
 *
 * @param status expected HTTP status
 * @param json   expected JSON values by top-level key, matched like MockMvc's jsonPath(...).value(...)
 */
public record HttpExpectation(int status, Map<String, Object> json) {

    public HttpExpectation {
        json = json == null ? Map.of() : java.util.Collections.unmodifiableMap(new LinkedHashMap<>(json));
    }
}
