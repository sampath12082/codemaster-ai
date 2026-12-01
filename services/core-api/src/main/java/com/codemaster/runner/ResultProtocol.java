package com.codemaster.runner;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The lines a driver prints: one start marker, then a hash of each value it produced. The driver never
 * says whether a test passed. The server decides that by comparing hashes from two separate containers.
 */
final class ResultProtocol {

    static final String START = "CM-START";
    static final String RESULT = "CM-RESULT";

    private static final Pattern LINE = Pattern.compile("(?m)^" + RESULT + " (\\d{1,6}) ([0-9a-f]{64})\\r?$");

    private ResultProtocol() {
    }

    static boolean started(String stdout) {
        return stdout.contains(START);
    }

    /** Hash by test index. An index reported more than once is dropped, so printing guesses does not help. */
    static Map<Integer, String> hashes(String stdout) {
        Map<Integer, String> found = new HashMap<>();
        Set<Integer> repeated = new HashSet<>();
        Matcher m = LINE.matcher(stdout);
        while (m.find()) {
            int index = Integer.parseInt(m.group(1));
            if (found.put(index, m.group(2)) != null) {
                repeated.add(index);
            }
        }
        found.keySet().removeAll(repeated);
        return found;
    }
}
