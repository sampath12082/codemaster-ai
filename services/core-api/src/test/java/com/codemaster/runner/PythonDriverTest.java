package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class PythonDriverTest {

    @Test
    void callsTheEntryFunctionForEachTestAndComparesWithEquals() {
        ExecutionSpec spec = new ExecutionSpec("python:3.12-slim", Language.PYTHON, "",
                List.of(new TestCase("'a1 b2'", "{'a1': 1, 'b2': 1}", false), new TestCase("''", "{}", true)),
                Limits.hidden(), "count_words");

        String driver = PythonDriver.source(spec);

        assertThat(driver).startsWith("import solution\n");
        assertThat(driver).contains("got = solution.count_words('a1 b2')");
        assertThat(driver).contains("exp = {'a1': 1, 'b2': 1}");
        assertThat(driver).contains("got = solution.count_words('')");
        assertThat(driver).contains("except BaseException:");
        assertThat(driver).contains("print(f\"PASSED {passed} FAILED {failed}\")");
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
