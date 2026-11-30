package com.codemaster.runner;

/**
 * Writes the Java driver that calls the learner's method for each test and prints the counts.
 * Expected values use java.util.Objects.deepEquals, so arrays and lists compare by content.
 */
final class JavaDriver {

    static final String SOLUTION_CLASS = "Solution";

    private JavaDriver() {
    }

    static String source(ExecutionSpec spec) {
        StringBuilder checks = new StringBuilder();
        for (int i = 0; i < spec.tests().size(); i++) {
            TestCase test = spec.tests().get(i);
            checks.append("        try {\n")
                    .append("            Object got = new ").append(SOLUTION_CLASS).append("().")
                    .append(spec.entryMethod()).append("(").append(test.input()).append(");\n")
                    .append("            Object exp = ").append(test.expectedOutput()).append(";\n")
                    .append("            if (java.util.Objects.deepEquals(got, exp)) passed++; else failed++;\n")
                    .append("        } catch (Throwable t) { failed++; }  // test ").append(i).append("\n");
        }
        return "public class Driver {\n"
                + "    public static void main(String[] args) {\n"
                + "        int passed = 0, failed = 0;\n"
                + checks
                + "        System.out.println(\"PASSED \" + passed + \" FAILED \" + failed);\n"
                + "    }\n}\n";
    }
}
