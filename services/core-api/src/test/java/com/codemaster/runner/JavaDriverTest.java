package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class JavaDriverTest {

    private static final TestCase VISIBLE = new TestCase("1234", "98765", false);
    private static final TestCase HIDDEN = new TestCase("new int[]{1,2}", "List.of(\"secret\")", true);
    private static final ExecutionSpec SPEC = new ExecutionSpec("eclipse-temurin:21", Language.JAVA, "",
            List.of(VISIBLE, HIDDEN), Limits.hidden(), "sumOfDigits");

    @Test
    void visibleDriverCallsTheEntryMethodAndReportsDetailsOnlyForVisibleInputs() {
        String driver = JavaDriver.learnerSource("sumOfDigits", List.of(VISIBLE), true);

        assertThat(driver).contains("new Solution().sumOfDigits(1234)").contains("show(out, 0, value)");
        assertThat(driver).contains("detail(out, 0, t)");
        assertThat(driver).doesNotContain("98765").doesNotContain("secret");
    }

    @Test
    void hiddenDriverHasNoDetailReportingAndNeverHoldsExpectedValues() {
        String driver = JavaDriver.learnerSource("sumOfDigits", List.of(HIDDEN), false);

        assertThat(driver).contains("new Solution().sumOfDigits(new int[]{1,2})");
        assertThat(driver).doesNotContain("show(out").doesNotContain("detail(out").doesNotContain("@ERROR@");
        assertThat(driver).doesNotContain("1234").doesNotContain("98765").doesNotContain("secret");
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
        String source = JavaDriver.solutionSource("public int one() {\n    return 1;\n}").text();

        assertThat(source).contains("public class Solution { public int one()").endsWith("\n}\n");
    }

    @Test
    void keepsLeadingCommentsAndImportsOutsideTheWrapper() {
        String source = JavaDriver.solutionSource(
                "// class Solution helper\nimport java.time.Year;\n\npublic int one() { return 1; }").text();

        assertThat(source).contains("import java.time.Year;\n\npublic class Solution { public int one()");
    }

    @Test
    void doesNotWrapAFullSolutionClass() {
        String code = "import java.time.Year;\n\npublic class Solution { }";

        assertThat(JavaDriver.solutionSource(code).text()).endsWith(code).containsOnlyOnce("class Solution");
    }

    @Test
    void wrappingNeverAddsALineSoLineNumbersAreTheLearnersOwn() {
        String code = "// note\nimport java.time.Year;\n\npublic int one() {\n    return 1\n}";
        String text = JavaDriver.solutionSource(code).text();

        // Only the class's closing brace is added, after the learner's last line.
        assertThat(text.split("\n", -1)).hasSize(code.split("\n", -1).length + 2);
        assertThat(text.split("\n", -1)[4]).isEqualTo("    return 1");
    }
}
