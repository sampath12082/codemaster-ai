package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class JavaDriverTest {

    private static final ExecutionSpec SPEC = new ExecutionSpec("eclipse-temurin:21", Language.JAVA, "",
            List.of(new TestCase("1234", "98765", false), new TestCase("new int[]{1,2}", "List.of(\"secret\")", true)),
            Limits.hidden(), "sumOfDigits");

    @Test
    void learnerDriverCallsTheEntryMethodAndNeverHoldsExpectedValues() {
        String driver = JavaDriver.source(SPEC);

        assertThat(driver).contains("new Solution().sumOfDigits(1234)").contains("new Solution().sumOfDigits(new int[]{1,2})");
        assertThat(driver).doesNotContain("98765").doesNotContain("secret");
    }

    @Test
    void expectedDriverEvaluatesExpectedValuesWithoutTouchingLearnerCode() {
        String driver = JavaDriver.expectedSource(SPEC);

        assertThat(driver).contains("Object value = 98765;").contains("List.of(\"secret\")");
        assertThat(driver).doesNotContain("Solution");
        assertThat(ProcessContainerRunner.expectedFiles(SPEC)).containsOnlyKeys("Driver.java");
    }

    @Test
    void wrapsMethodOnlySubmissionsInASolutionClass() {
        String source = JavaDriver.solutionSource("public int one() {\n    return 1;\n}");

        assertThat(source).contains("public class Solution { public int one()").endsWith("\n}\n");
    }

    @Test
    void keepsLeadingCommentsAndImportsOutsideTheWrapper() {
        String source = JavaDriver.solutionSource(
                "// class Solution helper\nimport java.time.Year;\n\npublic int one() { return 1; }");

        assertThat(source).contains("import java.time.Year;\n\npublic class Solution { public int one()");
    }

    @Test
    void doesNotWrapAFullSolutionClass() {
        String code = "import java.time.Year;\n\npublic class Solution { }";

        assertThat(JavaDriver.solutionSource(code)).endsWith(code).containsOnlyOnce("class Solution");
    }
}
