package com.codemaster.runner;

import com.codemaster.runner.ExecutionResult.Status;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.test.util.JsonPathExpectationsHelper;

/**
 * Reads the container's output and compares each reported response with its expectation on the host.
 *
 * <p>The container prints {@code CM-RESULT index status base64(body)} for each request it could answer. The
 * learner's code runs in the same process, so it can print lines too. A request whose index appears more
 * than once fails, and so does a request with no line at all. Nothing in the container can say a test passed.
 */
final class SpringJudge {

    static final String START = "CM-START";
    static final String RESULT = "CM-RESULT";
    static final String BOOT_FAILED = "CM-BOOT-FAILED";

    private static final Pattern RESULT_LINE =
            Pattern.compile("(?m)^" + RESULT + " (\\d{1,6}) (\\d{3}) ([A-Za-z0-9+/=]*)\\r?$");

    private SpringJudge() {
    }

    /** One response the container reported for a request. */
    record Observed(int status, String body) {
    }

    /** Reported responses by index, and the indexes reported more than once. */
    record Parsed(Map<Integer, Observed> byIndex, Set<Integer> repeated) {
    }

    static ExecutionResult judge(SpringExecutionSpec spec, int exitCode, String stdout, String stderr,
            long runtimeMs) {
        int total = spec.requests().size();
        if (exitCode == 3 && stdout.startsWith(ProcessContainerRunner.COMPILE_FAILED)) {
            String compileLog = stdout.substring(ProcessContainerRunner.COMPILE_FAILED.length()).strip();
            return new ExecutionResult(Status.COMPILE_ERROR, false, 0, total, runtimeMs, 0, "", stderr,
                    List.of(compileLog));
        }
        // 124 is timeout(1) and 137 is SIGKILL, which Docker sends when the memory limit is hit.
        if (exitCode == 124 || exitCode == 137) {
            return new ExecutionResult(Status.TIMEOUT, true, 0, total, runtimeMs, 0, stdout, stderr, List.of());
        }
        if (!stdout.contains(START)) {
            return new ExecutionResult(Status.INTERNAL_ERROR, false, 0, total, 0, 0, "",
                    "driver produced no result (exit " + exitCode + "): " + stderr.strip(), List.of());
        }
        if (stdout.lines().anyMatch(BOOT_FAILED::equals)) {
            // The application context did not start. That is the learner's code, so every check fails.
            return new ExecutionResult(Status.COMPLETED, true, 0, total, runtimeMs, 0, stdout, stderr, List.of());
        }

        Parsed parsed = parse(stdout);
        int passed = 0;
        for (int i = 0; i < total; i++) {
            Observed observed = parsed.byIndex().get(i);
            if (observed != null && !parsed.repeated().contains(i)
                    && matches(spec.expectations().get(i), observed)) {
                passed++;
            }
        }
        return new ExecutionResult(Status.COMPLETED, true, passed, total - passed, runtimeMs, 0, stdout, stderr,
                List.of());
    }

    static Parsed parse(String stdout) {
        Map<Integer, Observed> found = new HashMap<>();
        Set<Integer> repeated = new HashSet<>();
        Matcher m = RESULT_LINE.matcher(stdout);
        while (m.find()) {
            int index = Integer.parseInt(m.group(1));
            Observed observed;
            try {
                observed = new Observed(Integer.parseInt(m.group(2)),
                        new String(Base64.getDecoder().decode(m.group(3)), StandardCharsets.UTF_8));
            } catch (IllegalArgumentException malformed) {
                observed = null;
            }
            if (found.containsKey(index) || observed == null) {
                repeated.add(index);
            }
            if (observed != null) {
                found.putIfAbsent(index, observed);
            }
        }
        found.keySet().removeAll(repeated);
        return new Parsed(found, repeated);
    }

    /**
     * The status must equal the expected status, and each expected JSON value must match with the same
     * matcher MockMvc uses for jsonPath(...).value(...).
     */
    static boolean matches(HttpExpectation expectation, Observed observed) {
        if (observed.status() != expectation.status()) {
            return false;
        }
        for (Map.Entry<String, Object> entry : expectation.json().entrySet()) {
            try {
                new JsonPathExpectationsHelper("$." + entry.getKey()).assertValue(observed.body(), entry.getValue());
            } catch (AssertionError | RuntimeException mismatch) {
                return false;
            }
        }
        return true;
    }
}
