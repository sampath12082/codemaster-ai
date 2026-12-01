package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class JavaDriverTest {

    @Test
    void callsTheEntryMethodForEachTestAndUsesDeepEquals() {
        ExecutionSpec spec = new ExecutionSpec("eclipse-temurin:21", Language.JAVA, "",
                List.of(new TestCase("1234", "10", false), new TestCase("new int[]{1,2}", "new int[]{1,2}", true)),
                Limits.hidden(), "sumOfDigits");

        String driver = JavaDriver.source(spec);

        assertThat(driver).contains("new Solution().sumOfDigits(1234)");
        assertThat(driver).contains("Object exp = 10;");
        assertThat(driver).contains("java.util.Objects.deepEquals(got, exp)");
        assertThat(driver).contains("PASSED ").contains(" FAILED ");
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
