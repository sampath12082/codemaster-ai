package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

class StubContainerRunnerTest {

    @Test
    void neverReportsLearnerCodeAsPassed() {
        ExecutionSpec spec = new ExecutionSpec(
                "eclipse-temurin:21",
                Language.JAVA,
                "class Solution { public static void main(String[] a) {} }",
                List.of(new TestCase("1", "1", false), new TestCase("2", "2", true)),
                Limits.hidden(),
                "main");

        ExecutionResult result = new StubContainerRunner().run(spec);

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.INTERNAL_ERROR);
        assertThat(result.allPassed()).isFalse();
        assertThat(result.failed()).isEqualTo(2);
    }
}
