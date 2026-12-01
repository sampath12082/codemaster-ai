package com.codemaster.runner;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The lines a driver prints. The driver never says whether a test passed. The server decides that by
 * comparing hashes from two separate containers. Visible runs also print values and errors, which the
 * server shows to the learner. Hidden runs print only hashes and "threw" markers.
 */
final class ResultProtocol {

    static final String START = "CM-START";
    static final String RESULT = "CM-RESULT";
    static final String THREW = "CM-THREW";
    static final String VALUE = "CM-VALUE";
    static final String ERROR = "CM-ERROR";
    static final String NOENTRY = "CM-NOENTRY";
    static final String SIGNATURE = "CM-SIGNATURE";
    static final String SYNTAX = "CM-SYNTAX";

    private static final Pattern RESULT_LINE =
            Pattern.compile("(?m)^" + RESULT + " (\\d{1,6}) ([0-9a-f]{64})\\r?$");
    private static final Pattern THREW_LINE = Pattern.compile("(?m)^" + THREW + " (\\d{1,6})\\r?$");
    private static final Pattern VALUE_LINE =
            Pattern.compile("(?m)^" + VALUE + " (\\d{1,6}) ([A-Za-z0-9+/=]*)\\r?$");
    private static final Pattern ERROR_LINE =
            Pattern.compile("(?m)^" + ERROR + " (\\d{1,6}) (\\d{1,6}) ([A-Za-z0-9+/=]*) ([A-Za-z0-9+/=]*)\\r?$");
    private static final Pattern SYNTAX_LINE =
            Pattern.compile("(?m)^" + SYNTAX + " (\\d{1,6}) (\\d{1,6}) ([A-Za-z0-9+/=]*)\\r?$");

    private ResultProtocol() {
    }

    /** An error a driver reported for a visible test. */
    record ErrorReport(int line, String type, String message) {
    }

    /** A syntax error reported by the Python compile check. */
    record Syntax(int line, int column, String message) {
    }

    /** Everything a driver printed that the server reads. */
    record Parsed(Map<Integer, String> hashes, Set<Integer> threw, Map<Integer, String> values,
                  Map<Integer, ErrorReport> errors, boolean noEntry) {
    }

    static boolean started(String stdout) {
        return stdout.contains(START);
    }

    /** Hash by test index. An index reported more than once is dropped, so printing guesses does not help. */
    static Map<Integer, String> hashes(String stdout) {
        Map<Integer, String> found = new HashMap<>();
        Set<Integer> repeated = new HashSet<>();
        Matcher m = RESULT_LINE.matcher(stdout);
        while (m.find()) {
            int index = Integer.parseInt(m.group(1));
            if (found.put(index, m.group(2)) != null) {
                repeated.add(index);
            }
        }
        found.keySet().removeAll(repeated);
        return found;
    }

    static Parsed parse(String stdout) {
        Map<Integer, String> values = new HashMap<>();
        Matcher v = VALUE_LINE.matcher(stdout);
        while (v.find()) {
            values.putIfAbsent(Integer.parseInt(v.group(1)), decode(v.group(2)));
        }
        Map<Integer, ErrorReport> errors = new HashMap<>();
        Matcher e = ERROR_LINE.matcher(stdout);
        while (e.find()) {
            errors.putIfAbsent(Integer.parseInt(e.group(1)),
                    new ErrorReport(Integer.parseInt(e.group(2)), decode(e.group(3)), decode(e.group(4))));
        }
        Set<Integer> threw = new HashSet<>();
        Matcher t = THREW_LINE.matcher(stdout);
        while (t.find()) {
            threw.add(Integer.parseInt(t.group(1)));
        }
        return new Parsed(hashes(stdout), threw, values, errors, stdout.contains(NOENTRY));
    }

    /** Syntax errors printed by the Python compile check, in order. */
    static java.util.List<Syntax> syntaxErrors(String log) {
        java.util.List<Syntax> found = new java.util.ArrayList<>();
        Matcher m = SYNTAX_LINE.matcher(log);
        while (m.find()) {
            found.add(new Syntax(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), decode(m.group(3))));
        }
        return found;
    }

    private static String decode(String base64) {
        try {
            return new String(Base64.getDecoder().decode(base64), StandardCharsets.UTF_8);
        } catch (IllegalArgumentException e) {
            return "";
        }
    }
}
