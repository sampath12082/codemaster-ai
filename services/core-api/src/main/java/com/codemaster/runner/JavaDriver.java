package com.codemaster.runner;

import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Writes the Java drivers. A learner driver calls the learner's method for each test input. A visible
 * driver also reports values and exceptions, and a hidden driver reports only a hash or a "threw" marker.
 * The expected driver evaluates expected values and runs without any learner code. Every driver prints
 * hashes of a canonical form of each value, which treats JDK values as equals does, except that arrays
 * compare by content at any depth.
 */
final class JavaDriver {

    static final String SOLUTION_CLASS = "Solution";
    static final String SOLUTION_FILE = SOLUTION_CLASS + ".java";
    static final String DRIVER_FILE = "Driver.java";

    /**
     * Imports available to every file. Kept on one line, with no line break, so that the line numbers of the
     * learner's code are unchanged.
     */
    private static final String IMPORTS = "import java.util.*; import java.util.concurrent.*; "
            + "import java.util.concurrent.atomic.*; import java.util.function.*; import java.util.stream.*; ";

    private static final String WRAPPER_START = "public class " + SOLUTION_CLASS + " { ";

    private static final Pattern DECLARES_SOLUTION =
            Pattern.compile("(?m)(?:^|[;}])\\s*(?:(?:public|final)\\s+)*class\\s+" + SOLUTION_CLASS + "\\b");

    /** Comments and imports at the top of a submission, which must stay outside the class body. */
    private static final Pattern HEADER =
            Pattern.compile("\\A(?:\\s|//[^\\n]*+\\n|/\\*(?s:.*?)\\*/|import\\s[\\w.*\\s]*+;)*+");

    private JavaDriver() {
    }

    /**
     * The learner's file as javac sees it. The runner adds imports to line 1 and a class header where the
     * body starts, both on existing lines, so line numbers match. Columns move, and this record maps them back.
     */
    record SolutionSource(String text, int importsLength, int wrapLine, int headerTailLength, int wrapLength) {

        /** Maps a 1-based column of a line in the wrapped file to a 1-based column of the learner's line, or 0. */
        int learnerColumn(int line, int column) {
            if (column <= 0) {
                return 0;
            }
            int index = column - 1;
            if (line == 1) {
                index -= importsLength;
            }
            if (index < 0) {
                return 1;
            }
            if (wrapLength > 0 && line == wrapLine) {
                if (index >= headerTailLength && index < headerTailLength + wrapLength) {
                    return headerTailLength + 1;
                }
                if (index >= headerTailLength + wrapLength) {
                    index -= wrapLength;
                }
            }
            return index + 1;
        }
    }

    /** The learner may submit a whole Solution class, or only its methods, which are then wrapped in one. */
    static SolutionSource solutionSource(String code) {
        if (DECLARES_SOLUTION.matcher(code).find()) {
            return new SolutionSource(IMPORTS + code, IMPORTS.length(), 0, 0, 0);
        }
        Matcher header = HEADER.matcher(code);
        int bodyStart = header.lookingAt() ? header.end() : 0;
        String head = code.substring(0, bodyStart);
        int lastBreak = head.lastIndexOf('\n');
        int wrapLine = (int) head.chars().filter(c -> c == '\n').count() + 1;
        String text = IMPORTS + head + WRAPPER_START + code.substring(bodyStart) + "\n}\n";
        return new SolutionSource(text, IMPORTS.length(), wrapLine, head.length() - (lastBreak + 1),
                WRAPPER_START.length());
    }

    /**
     * The driver for a learner's container. Visible mode adds reporting of values and exceptions, which may
     * only ever be given visible tests. Hidden mode has no such code.
     */
    static String learnerSource(String entryMethod, List<TestCase> tests, boolean visible) {
        return driver(tests.stream()
                .map(test -> "new " + SOLUTION_CLASS + "()." + entryMethod + "(" + test.input() + ")")
                .toList(), visible);
    }

    /** The driver for the container that holds no learner code. */
    static String expectedSource(ExecutionSpec spec) {
        return driver(spec.tests().stream().map(TestCase::expectedOutput).toList(), false);
    }

    private static String driver(List<String> expressions, boolean visible) {
        StringBuilder checks = new StringBuilder();
        for (int i = 0; i < expressions.size(); i++) {
            checks.append("        try {\n")
                    .append("            Object value = ").append(expressions.get(i)).append(";\n");
            if (visible) {
                checks.append("            show(out, ").append(i).append(", value);\n");
            }
            checks.append("            report(out, ").append(i).append(", value);\n")
                    .append("        } catch (Throwable t) { ");
            if (visible) {
                checks.append("detail(out, ").append(i).append(", t); ");
            }
            checks.append("threw(out, ").append(i).append("); }  // test ").append(i).append("\n");
        }
        return IMPORTS + "public class Driver {\n"
                + "    public static void main(String[] args) {\n"
                + "        java.io.PrintStream out = System.out;\n"
                + "        out.println(\"" + ResultProtocol.START + "\");\n"
                + checks
                + "    }\n\n"
                + HELPERS.replace("@RESULT@", ResultProtocol.RESULT).replace("@THREW@", ResultProtocol.THREW)
                + (visible ? VISIBLE_HELPERS.replace("@VALUE@", ResultProtocol.VALUE)
                        .replace("@ERROR@", ResultProtocol.ERROR) : "")
                + "}\n";
    }

    /** Hashing and the "threw" marker. Every driver has these. Containers have no shared code, so they are inlined. */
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

                static void threw(java.io.PrintStream out, int index) {
                    out.println();
                    out.println("@THREW@ " + index);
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

    /**
     * Reporting for visible tests only. Values are shortened and sent base64 encoded, so a line break in a
     * value cannot forge another protocol line. Exceptions report only the learner's own line number.
     */
    private static final String VISIBLE_HELPERS = """
                static void show(java.io.PrintStream out, int index, Object value) {
                    try {
                        out.println();
                        out.println("@VALUE@ " + index + " " + b64(display(value)));
                        out.flush();
                    } catch (Throwable ignored) {
                    }
                }

                static void detail(java.io.PrintStream out, int index, Throwable t) {
                    try {
                        int line = 0;
                        for (StackTraceElement e : t.getStackTrace()) {
                            if ("Solution.java".equals(e.getFileName())) {
                                line = e.getLineNumber();
                                break;
                            }
                        }
                        out.println();
                        out.println("@ERROR@ " + index + " " + line + " " + b64(t.getClass().getName()) + " "
                                + b64(String.valueOf(t.getMessage())));
                        out.flush();
                    } catch (Throwable ignored) {
                    }
                }

                static String display(Object value) {
                    if (value == null) {
                        return "null";
                    }
                    if (value instanceof String s) {
                        return "\\"" + s + "\\"";
                    }
                    if (value instanceof Character c) {
                        return "'" + c + "'";
                    }
                    if (value.getClass().isArray()) {
                        StringBuilder text = new StringBuilder("[");
                        for (int i = 0; i < java.lang.reflect.Array.getLength(value); i++) {
                            if (i > 0) {
                                text.append(", ");
                            }
                            text.append(display(java.lang.reflect.Array.get(value, i)));
                        }
                        return text.append("]").toString();
                    }
                    return String.valueOf(value);
                }

                static String b64(String text) {
                    String cut = text.length() > 500 ? text.substring(0, 500) + "..." : text;
                    return java.util.Base64.getEncoder().encodeToString(
                            cut.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                }
            """;
}
