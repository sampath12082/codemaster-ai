package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class PythonDriverTest {

    private static final TestCase VISIBLE = new TestCase("'a1 b2'", "{'secret': 1}", false);
    private static final TestCase HIDDEN = new TestCase("''", "98765", true);
    private static final ExecutionSpec SPEC = new ExecutionSpec("python:3.12-slim", Language.PYTHON, "",
            List.of(VISIBLE, HIDDEN), Limits.hidden(), "count_words");

    @Test
    void visibleDriverCallsTheEntryFunctionAndReportsDetails() {
        String driver = PythonDriver.learnerSource("count_words", List.of(VISIBLE), true);

        assertThat(driver).contains("import solution").contains("_value = solution.count_words('a1 b2')");
        assertThat(driver).contains("_show(0, _value)").contains("_detail(0, _error)");
        assertThat(driver).doesNotContain("secret");
    }

    @Test
    void hiddenDriverHasNoDetailReportingAndNeverHoldsExpectedValues() {
        String driver = PythonDriver.learnerSource("count_words", List.of(HIDDEN), false);

        assertThat(driver).contains("_value = solution.count_words('')");
        assertThat(driver).doesNotContain("_show(").doesNotContain("_detail(").doesNotContain("@ERROR@");
        assertThat(driver).doesNotContain("98765").doesNotContain("secret");
    }

    @Test
    void expectedDriverEvaluatesExpectedValuesWithoutImportingLearnerCode() {
        String driver = PythonDriver.expectedSource(SPEC);

        assertThat(driver).contains("_value = {'secret': 1}").contains("_value = 98765");
        assertThat(driver).doesNotContain("solution");
        assertThat(ProcessContainerRunner.expectedFiles(SPEC)).containsOnlyKeys("driver.py");
    }

    @Test
    void pythonScriptChecksTheLearnersFileBeforeRunningTheDriver() {
        String script = ProcessContainerRunner.scriptFor(Language.PYTHON);

        assertThat(script).contains("python check.py > compile.log 2>&1");
        assertThat(script).contains("echo COMPILE_FAILED");
        assertThat(script).endsWith("&& python driver.py");
        assertThat(PythonDriver.CHECK_SOURCE).contains("CM-SYNTAX");
    }
}
