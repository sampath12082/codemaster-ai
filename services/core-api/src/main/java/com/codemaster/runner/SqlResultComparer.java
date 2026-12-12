package com.codemaster.runner;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Parses sqlcmd output and compares it with expected rows. The runner calls sqlcmd with
 * {@code -s "|" -W -h -1}, so each result row is one line of pipe-separated cells with no header.
 */
final class SqlResultComparer {

    private SqlResultComparer() {
    }

    /** Splits sqlcmd output into rows of trimmed cells. Blank lines and sqlcmd messages are ignored. */
    static List<List<String>> parse(String output) {
        List<List<String>> rows = new ArrayList<>();
        for (String line : output.split("\\R")) {
            String trimmed = line.strip();
            if (trimmed.isEmpty() || trimmed.startsWith("(") && trimmed.endsWith("rows affected)")
                    || trimmed.startsWith("Warning: Null value is eliminated")) {
                continue;
            }
            List<String> cells = new ArrayList<>();
            for (String cell : trimmed.split("\\|", -1)) {
                cells.add(cell.strip());
            }
            rows.add(List.copyOf(cells));
        }
        return List.copyOf(rows);
    }

    /**
     * Compares rows exactly. When {@code ordered} is false the row order is ignored, but each row
     * still has to match exactly, including duplicates.
     */
    static boolean matches(List<List<String>> expected, List<List<String>> actual, boolean ordered) {
        if (expected.size() != actual.size()) {
            return false;
        }
        if (ordered) {
            return expected.equals(actual);
        }
        Comparator<List<String>> byText = Comparator.comparing(List::toString);
        List<List<String>> e = new ArrayList<>(expected);
        List<List<String>> a = new ArrayList<>(actual);
        e.sort(byText);
        a.sort(byText);
        return e.equals(a);
    }
}
