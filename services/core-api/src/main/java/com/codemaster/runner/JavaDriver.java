package com.codemaster.runner;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Writes the two Java drivers. One calls the learner's method for each test input. The other evaluates the
 * expected values and runs without any learner code. Both print a hash of a canonical form of each value,
 * which treats JDK values as equals would, except that arrays compare by content at any depth.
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

    /** The driver for the learner's container. It holds the test inputs and never the expected values. */
    static String source(ExecutionSpec spec) {
        return driver(spec.tests().stream()
                .map(test -> "new " + SOLUTION_CLASS + "()." + spec.entryMethod() + "(" + test.input() + ")")
                .toList());
    }

    /** The driver for the container that holds no learner code. */
    static String expectedSource(ExecutionSpec spec) {
        return driver(spec.tests().stream().map(TestCase::expectedOutput).toList());
    }

    private static String driver(List<String> expressions) {
        StringBuilder checks = new StringBuilder();
        for (int i = 0; i < expressions.size(); i++) {
            checks.append("        try {\n")
                    .append("            Object value = ").append(expressions.get(i)).append(";\n")
                    .append("            report(out, ").append(i).append(", value);\n")
                    .append("        } catch (Throwable t) { }  // test ").append(i).append("\n");
        }
        return IMPORTS + "public class Driver {\n"
                + "    public static void main(String[] args) {\n"
                + "        java.io.PrintStream out = System.out;\n"
                + "        out.println(\"" + ResultProtocol.START + "\");\n"
                + checks
                + "    }\n\n"
                + HELPERS.replace("@RESULT@", ResultProtocol.RESULT)
                + "}\n";
    }

    /** Source of the methods that turn a value into a hash. Containers have no shared code, so it is inlined. */
    private static final String HELPERS = """
                static void report(java.io.PrintStream out, int index, Object value) throws Exception {
                    String form = canonical(value);
                    var digest = java.security.MessageDigest.getInstance("SHA-256");
                    for (int i = 0; i < form.length(); i++) {
                        digest.update((byte) (form.charAt(i) >> 8));
                        digest.update((byte) form.charAt(i));
                    }
                    StringBuilder hex = new StringBuilder();
                    for (byte b : digest.digest()) {
                        hex.append(String.format("%02x", b));
                    }
                    out.println();
                    out.println("@RESULT@ " + index + " " + hex);
                    out.flush();
                }

                static String canonical(Object value) {
                    if (value == null) {
                        return "null";
                    }
                    if (value.getClass().isArray()) {
                        Class<?> type = value.getClass().getComponentType();
                        List<String> parts = new ArrayList<>();
                        for (int i = 0; i < java.lang.reflect.Array.getLength(value); i++) {
                            parts.add(canonical(java.lang.reflect.Array.get(value, i)));
                        }
                        return join(type.isPrimitive() ? type.getName() + "[]" : "array", parts);
                    }
                    if (value instanceof List<?> list) {
                        return join("list", list.stream().map(Driver::canonical).toList());
                    }
                    if (value instanceof Set<?> set) {
                        return join("set", set.stream().map(Driver::canonical).sorted().toList());
                    }
                    if (value instanceof Map<?, ?> map) {
                        return join("map", map.entrySet().stream()
                                .map(e -> join("entry", List.of(canonical(e.getKey()), canonical(e.getValue()))))
                                .sorted().toList());
                    }
                    if (value instanceof Optional<?> optional) {
                        return join("optional", optional.stream().map(Driver::canonical).toList());
                    }
                    String text = value instanceof Double d ? Long.toString(Double.doubleToLongBits(d))
                            : value instanceof Float f ? Integer.toString(Float.floatToIntBits(f))
                            : value.toString();
                    return join("value", List.of(value.getClass().getName(), String.valueOf(text)));
                }

                static String join(String tag, List<String> parts) {
                    StringBuilder joined = new StringBuilder(tag).append('(');
                    for (String part : parts) {
                        joined.append(part.length()).append(':').append(part);
                    }
                    return joined.append(')').toString();
                }
            """;
}
