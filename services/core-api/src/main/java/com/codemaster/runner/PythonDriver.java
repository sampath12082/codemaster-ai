package com.codemaster.runner;

/**
 * Writes the Python driver that imports the learner's module, calls the entry function for each test
 * and prints the counts. Test inputs and expected values are Python literal expressions from the content.
 */
final class PythonDriver {

    static final String SOLUTION_MODULE = "solution";
    static final String SOLUTION_FILE = SOLUTION_MODULE + ".py";
    static final String DRIVER_FILE = "driver.py";

    private PythonDriver() {
    }

    static String source(ExecutionSpec spec) {
        StringBuilder checks = new StringBuilder();
        for (int i = 0; i < spec.tests().size(); i++) {
            TestCase test = spec.tests().get(i);
            checks.append("try:\n")
                    .append("    got = ").append(SOLUTION_MODULE).append(".").append(spec.entryMethod())
                    .append("(").append(test.input()).append(")\n")
                    .append("    exp = ").append(test.expectedOutput()).append("\n")
                    .append("    if got == exp:\n")
                    .append("        passed += 1\n")
                    .append("    else:\n")
                    .append("        failed += 1\n")
                    .append("except BaseException:  # test ").append(i).append("\n")
                    .append("    failed += 1\n");
        }
        return "import " + SOLUTION_MODULE + "\n"
                + "passed = 0\n"
                + "failed = 0\n"
                + checks
                + "print(f\"PASSED {passed} FAILED {failed}\")\n";
    }
}
