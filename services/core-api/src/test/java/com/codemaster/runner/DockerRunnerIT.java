package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

/**
 * Runs real code in Docker. Enabled only when CM_DOCKER_TESTS=1 and Docker is running, so it
 * never runs in the sandbox. Run it on a machine with Docker:
 *   CM_DOCKER_TESTS=1 mvn -B test -Dtest=DockerRunnerIT
 */
@EnabledIfEnvironmentVariable(named = "CM_DOCKER_TESTS", matches = "1")
class DockerRunnerIT {

    @Test
    void passingSolutionPassesAndWrongOneFails() {
        var runner = new ProcessContainerRunner();
        String good = "public class Solution { public int sumOfDigits(int n) { int s = 0; while (n > 0) { s += n % 10; n /= 10; } return s; } }";
        String bad = "public class Solution { public int sumOfDigits(int n) { return 0; } }";
        List<TestCase> tests = List.of(new TestCase("1234", "10", false), new TestCase("9", "9", true));

        ExecutionResult ok = runner.run(new ExecutionSpec("eclipse-temurin:21", Language.JAVA, good, tests, Limits.sample(), "sumOfDigits"));
        ExecutionResult wrong = runner.run(new ExecutionSpec("eclipse-temurin:21", Language.JAVA, bad, tests, Limits.sample(), "sumOfDigits"));

        assertThat(ok.allPassed()).isTrue();
        assertThat(wrong.allPassed()).isFalse();
        assertThat(wrong.failed()).isEqualTo(2);
    }

    @Test
    void methodOnlySubmissionCanUseCollectionsInCodeAndTests() {
        var runner = new ProcessContainerRunner();
        String code = "public List<Integer> reversed(List<Integer> in) {\n"
                + "    var out = new ArrayList<>(in);\n    Collections.reverse(out);\n    return out;\n}";

        ExecutionResult result = runner.run(new ExecutionSpec("eclipse-temurin:21", Language.JAVA, code,
                List.of(new TestCase("List.of(1,2)", "List.of(2,1)", false)), Limits.sample(), "reversed"));

        assertThat(result.allPassed()).isTrue();
    }

    @Test
    void networkAccessIsBlocked() {
        var runner = new ProcessContainerRunner();
        String code = "public class Solution { public int ping(int n) throws Exception { "
                + "try (var s = new java.net.Socket()) { s.connect(new java.net.InetSocketAddress(\"1.1.1.1\", 80), 2000); return 1; } "
                + "catch (Exception e) { return 0; } } }";
        ExecutionResult result = runner.run(new ExecutionSpec("eclipse-temurin:21", Language.JAVA, code,
                List.of(new TestCase("0", "0", false)), Limits.sample(), "ping"));

        assertThat(result.allPassed()).isTrue();
    }

    @Test
    void infiniteLoopIsStoppedAtTheWallTime() {
        var runner = new ProcessContainerRunner();
        String code = "public class Solution { public int spin(int n) { while (true) { } } }";
        ExecutionResult result = runner.run(new ExecutionSpec("eclipse-temurin:21", Language.JAVA, code,
                List.of(new TestCase("0", "0", false)), Limits.sample(), "spin"));

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.TIMEOUT);
    }
}
