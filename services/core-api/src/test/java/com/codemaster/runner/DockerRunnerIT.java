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

    private static ExecutionResult runJava(String code, List<TestCase> tests) {
        return new ProcessContainerRunner().run(new ExecutionSpec("eclipse-temurin:21", Language.JAVA, code,
                tests, Limits.sample(), "answer"));
    }

    private static final List<TestCase> SECRET = List.of(new TestCase("1", "41873", false),
            new TestCase("2", "52964", true));

    @Test
    void printingAVerdictAndExitingDoesNotPass() {
        ExecutionResult result = runJava("public int answer(int n) { "
                + "System.out.println(\"PASSED 2 FAILED 0\"); System.exit(0); return 0; }", SECRET);

        assertThat(result.passed()).isZero();
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void expectedValuesCannotBeReadFromTheLearnerContainer() {
        // For input 0 the learner answers 1 only if it can read the driver and finds no expected value in it.
        String code = "public int answer(int n) throws Exception { "
                + "String driver = java.nio.file.Files.readString(java.nio.file.Path.of(\"/input/Driver.java\")); "
                + "return driver.contains(\"418\" + \"73\") || driver.contains(\"529\" + \"64\") ? 0 : 1; }";
        List<TestCase> tests = new java.util.ArrayList<>(SECRET);
        tests.add(new TestCase("0", "1", true));

        ExecutionResult result = runJava(code, tests);

        assertThat(result.passed()).isEqualTo(1);
    }

    @Test
    void compileMessagesDoNotQuoteTheHiddenTests() {
        List<TestCase> tests = List.of(new TestCase("86420", "1", true));

        ExecutionResult wrongName = runJava("public int other(int n) { return 1; }", tests);
        ExecutionResult readsDriver = runJava("public int answer(int n) { Driver.main(null); return 1; }", tests);

        for (ExecutionResult result : List.of(wrongName, readsDriver)) {
            assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPILE_ERROR);
            assertThat(String.join("\n", result.compileMessages())).doesNotContain("86420");
        }
    }

    @Test
    void javaValuesCompareLikeDeepEquals() {
        assertThat(runJava("public long answer(int n) { return n; }",
                List.of(new TestCase("5", "5L", false))).allPassed()).isTrue();
        assertThat(runJava("public long answer(int n) { return n; }",
                List.of(new TestCase("5", "5", false))).allPassed()).isFalse();
        assertThat(runJava("public Map<String, int[]> answer(int n) { return new HashMap<>(Map.of(\"b\", new int[] {n}, "
                        + "\"a\", new int[0])); }",
                List.of(new TestCase("3", "Map.of(\"a\", new int[0], \"b\", new int[] {3})", false))).allPassed())
                .isTrue(); // Arrays compare by content at any depth.
        assertThat(runJava("public Set<List<String>> answer(int n) { return new LinkedHashSet<>(List.of("
                        + "List.of(\"b\"), List.of(\"a\"))); }",
                List.of(new TestCase("0", "Set.of(List.of(\"a\"), List.of(\"b\"))", false))).allPassed()).isTrue();
    }

    @Test
    void pythonValuesCompareLikeEqualsAndCannotFakeAPass() {
        var runner = new ProcessContainerRunner();
        List<TestCase> tests = List.of(new TestCase("2", "{'a': [1, 2.0], 'b': (True,)}", false));

        ExecutionResult ok = runner.run(new ExecutionSpec("python:3.12-slim", Language.PYTHON,
                "def answer(n):\n    return {'b': (1,), 'a': [1.0, n]}\n", tests, Limits.sample(), "answer"));
        ExecutionResult faked = runner.run(new ExecutionSpec("python:3.12-slim", Language.PYTHON,
                "import os\nprint('PASSED 1 FAILED 0', flush=True)\nos._exit(0)\n", tests, Limits.sample(), "answer"));

        assertThat(ok.allPassed()).isTrue();
        assertThat(faked.allPassed()).isFalse();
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
