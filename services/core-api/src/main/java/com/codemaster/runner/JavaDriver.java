package com.codemaster.runner;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Writes the Java driver that calls the learner's method for each test and prints the counts.
 * Expected values use java.util.Objects.deepEquals, so arrays and lists compare by content.
 */
final class JavaDriver {

    static final String SOLUTION_CLASS = "Solution";

    /**
     * Imports available to both files. The content validator provides the same packages. Kept on one line
     * so that line numbers in compile errors still match the learner's code.
     */
    private static final String IMPORTS = "import java.util.*; import java.util.concurrent.*; "
            + "import java.util.concurrent.atomic.*; import java.util.function.*; import java.util.stream.*; ";

    private static final Pattern DECLARES_SOLUTION =
            Pattern.compile("(?m)(?:^|[;}])\\s*(?:(?:public|final)\\s+)*class\\s+" + SOLUTION_CLASS + "\\b");

    /** Comments and imports at the top of a submission, which must stay outside the class body. */
    private static final Pattern HEADER =
            Pattern.compile("\\A(?:\\s|//[^\\n]*+\\n|/\\*(?s:.*?)\\*/|import\\s[\\w.*\\s]*+;)*+");

    private JavaDriver() {
    }

    /** The learner may submit a whole Solution class, or only its methods, which are then wrapped in one. */
    static String solutionSource(String code) {
        if (DECLARES_SOLUTION.matcher(code).find()) {
            return IMPORTS + code;
        }
        Matcher header = HEADER.matcher(code);
        int bodyStart = header.lookingAt() ? header.end() : 0;
        return IMPORTS + code.substring(0, bodyStart) + "public class " + SOLUTION_CLASS + " { "
                + code.substring(bodyStart) + "\n}\n";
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
        return IMPORTS + "public class Driver {\n"
                + "    public static void main(String[] args) {\n"
                + "        int passed = 0, failed = 0;\n"
                + checks
                + "        System.out.println(\"PASSED \" + passed + \" FAILED \" + failed);\n"
                + "    }\n}\n";
    }
}
