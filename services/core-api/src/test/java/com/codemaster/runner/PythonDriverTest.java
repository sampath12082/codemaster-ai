package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class PythonDriverTest {

    private static final ExecutionSpec SPEC = new ExecutionSpec("python:3.12-slim", Language.PYTHON, "",
            List.of(new TestCase("'a1 b2'", "{'secret': 1}", false), new TestCase("''", "98765", true)),
            Limits.hidden(), "count_words");

    @Test
    void learnerDriverCallsTheEntryFunctionAndNeverHoldsExpectedValues() {
        String driver = PythonDriver.source(SPEC);

        assertThat(driver).contains("import solution");
        assertThat(driver).contains("solution.count_words('a1 b2')").contains("solution.count_words('')");
        assertThat(driver).doesNotContain("secret").doesNotContain("98765");
    }

    @Test
    void expectedDriverEvaluatesExpectedValuesWithoutImportingLearnerCode() {
        String driver = PythonDriver.expectedSource(SPEC);

        assertThat(driver).contains("_report(0, {'secret': 1})").contains("_report(1, 98765)");
        assertThat(driver).doesNotContain("solution");
        assertThat(ProcessContainerRunner.expectedFiles(SPEC)).containsOnlyKeys("driver.py");
    }

    @Test
    void pythonScriptCompilesTheLearnersFileBeforeRunningTheDriver() {
        ExecutionSpec spec = new ExecutionSpec("python:3.12-slim", Language.PYTHON, "",
                List.of(new TestCase("1", "1", false)), Limits.hidden(), "f");

        String script = ProcessContainerRunner.scriptFor(spec);

        assertThat(script).contains("python -m py_compile solution.py");
        assertThat(script).contains("echo COMPILE_FAILED");
        assertThat(script).endsWith("&& python driver.py");
    }
}
