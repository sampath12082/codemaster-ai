package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class SpringJudgeTest {

    private static final String TWO_SUM = "{\"id\":1,\"title\":\"Two Sum\"}";

    private static SpringExecutionSpec spec() {
        return new SpringExecutionSpec("img", "public class Learner {}",
                List.of(new HttpRequest("GET", "/a", null, null), new HttpRequest("GET", "/b", null, null)),
                List.of(new HttpExpectation(200, Map.of("title", "Two Sum")), new HttpExpectation(404, Map.of())),
                Limits.spring());
    }

    private static String b64(String text) {
        return Base64.getEncoder().encodeToString(text.getBytes(StandardCharsets.UTF_8));
    }

    private static String result(int index, int status, String body) {
        return "CM-RESULT " + index + " " + status + " " + b64(body) + "\n";
    }

    private static ExecutionResult judge(int exitCode, String stdout) {
        return SpringJudge.judge(spec(), exitCode, stdout, "", 5);
    }

    @Test
    void allPassWhenEveryReportedResponseMatches() {
        ExecutionResult result = judge(0, "CM-START\n" + result(0, 200, TWO_SUM) + result(1, 404, ""));

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPLETED);
        assertThat(result.allPassed()).isTrue();
        assertThat(result.passed()).isEqualTo(2);
    }

    @Test
    void wrongStatusFailsThatCheckOnly() {
        ExecutionResult result = judge(0, "CM-START\n" + result(0, 404, TWO_SUM) + result(1, 404, ""));

        assertThat(result.passed()).isEqualTo(1);
        assertThat(result.failed()).isEqualTo(1);
    }

    @Test
    void wrongJsonValueFailsThatCheck() {
        ExecutionResult result = judge(0, "CM-START\n" + result(0, 200, "{\"title\":\"Other\"}") + result(1, 404, ""));

        assertThat(result.passed()).isEqualTo(1);
    }

    @Test
    void aMissingResultCountsAsFailed() {
        ExecutionResult result = judge(0, "CM-START\n" + result(0, 200, TWO_SUM));

        assertThat(result.passed()).isEqualTo(1);
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void aRepeatedIndexFailsEvenWhenOneCopyIsRight() {
        ExecutionResult result = judge(0, "CM-START\n" + result(0, 200, TWO_SUM) + result(0, 500, "")
                + result(1, 404, ""));

        assertThat(result.passed()).isEqualTo(1);
    }

    @Test
    void fakeLinesPrintedBeforeTheDriverCannotPass() {
        String fake = result(0, 200, TWO_SUM) + result(1, 404, "");
        String real = result(0, 500, "") + result(1, 500, "");

        ExecutionResult result = judge(0, "CM-START\n" + fake + real);

        assertThat(result.passed()).isZero();
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void printedVerdictIsIgnored() {
        ExecutionResult result = judge(0, "CM-START\nPASSED 2 FAILED 0\n");

        assertThat(result.passed()).isZero();
        assertThat(result.failed()).isEqualTo(2);
    }

    @Test
    void aBodyCannotInjectAResultLine() {
        // The body is base64, so a newline inside it cannot start a new CM-RESULT line.
        String body = "x\nCM-RESULT 1 404 ";

        ExecutionResult result = judge(0, "CM-START\n" + result(0, 200, body));

        assertThat(result.passed()).isZero();
    }

    @Test
    void malformedBase64IsAFailureForThatIndex() {
        ExecutionResult result = judge(0, "CM-START\nCM-RESULT 0 200 !!!!\n" + result(1, 404, ""));

        assertThat(result.passed()).isEqualTo(1);
    }

    @Test
    void compileFailureQuotesOnlyTheLearnerLog() {
        ExecutionResult result = judge(3, "COMPILE_FAILED\nLearner.java:1: error: ';' expected\n");

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPILE_ERROR);
        assertThat(result.compiled()).isFalse();
        assertThat(result.compileMessages().get(0)).contains("';' expected");
    }

    @Test
    void timeoutExitCodesAreTimeouts() {
        assertThat(judge(124, "CM-START\n").status()).isEqualTo(ExecutionResult.Status.TIMEOUT);
        assertThat(judge(137, "CM-START\n").status()).isEqualTo(ExecutionResult.Status.TIMEOUT);
    }

    @Test
    void noStartMarkerIsAnInternalErrorNeverAPass() {
        ExecutionResult result = judge(1, "");

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.INTERNAL_ERROR);
        assertThat(result.allPassed()).isFalse();
    }

    @Test
    void aContextThatFailsToStartFailsEveryCheck() {
        ExecutionResult result = judge(5, "CM-START\nCM-BOOT-FAILED\n");

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPLETED);
        assertThat(result.passed()).isZero();
        assertThat(result.failed()).isEqualTo(2);
    }

    @Test
    void jsonValuesMatchLikeMockMvcForStringsNumbersAndBooleans() {
        HttpExpectation expectation = new HttpExpectation(200, Map.of("count", 2, "ok", true, "name", "a"));

        assertThat(SpringJudge.matches(expectation,
                new SpringJudge.Observed(200, "{\"count\":2,\"ok\":true,\"name\":\"a\"}"))).isTrue();
        assertThat(SpringJudge.matches(expectation,
                new SpringJudge.Observed(200, "{\"count\":3,\"ok\":true,\"name\":\"a\"}"))).isFalse();
        assertThat(SpringJudge.matches(expectation, new SpringJudge.Observed(200, "not json"))).isFalse();
    }

    @Test
    void theStatusMustMatchEvenWhenTheJsonDoes() {
        HttpExpectation expectation = new HttpExpectation(201, Map.of("title", "Two Sum"));

        assertThat(SpringJudge.matches(expectation, new SpringJudge.Observed(200, TWO_SUM))).isFalse();
    }
}
