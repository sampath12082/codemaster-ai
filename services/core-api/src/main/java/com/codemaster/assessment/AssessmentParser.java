package com.codemaster.assessment;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Reads and checks the optional {@code assessment:} block of a YAML item. A malformed block stops the catalog
 * at startup, naming the question. Mirrors the checks in scripts/validate-content.py (assessment_errors).
 */
public final class AssessmentParser {

    static final int MAX_PROBES_CHARS = 400;
    static final int MAX_CONCEPT_CHARS = 80;
    static final int MAX_COMPLEXITY_CHARS = 60;
    static final int MAX_NOTE_CHARS = 240;
    static final int MAX_CONCEPTS = 8;
    static final int MAX_EDGE_CASES = 8;
    static final int MAX_FOLLOW_UPS = 6;

    private static final Set<String> KEYS = Set.of(
            "probes", "concepts", "time_complexity", "space_complexity", "edge_cases", "follow_ups");

    private AssessmentParser() {
    }

    /** The notes for an item, or null when the item has no assessment block. */
    public static AssessmentNotes parse(Map<String, Object> raw) {
        String id = text(raw.get("id"));
        if (!raw.containsKey("assessment")) {
            return null;
        }
        if (!(raw.get("assessment") instanceof Map<?, ?> block)) {
            throw fail(id, "assessment must be a mapping");
        }
        for (Object key : block.keySet()) {
            if (!KEYS.contains(String.valueOf(key))) {
                throw fail(id, "unknown key " + key + " in assessment");
            }
        }
        String probes = requiredText(id, block, "probes", MAX_PROBES_CHARS);
        List<String> concepts = list(id, block, "concepts", 1, MAX_CONCEPTS, MAX_CONCEPT_CHARS);
        String time = complexity(id, block, "time_complexity");
        String space = complexity(id, block, "space_complexity");
        List<String> edges = list(id, block, "edge_cases", 1, MAX_EDGE_CASES, MAX_NOTE_CHARS);
        List<String> followUps = list(id, block, "follow_ups", 1, MAX_FOLLOW_UPS, MAX_NOTE_CHARS);
        return new AssessmentNotes(probes, concepts, time, space, edges, followUps);
    }

    private static String requiredText(String id, Map<?, ?> block, String key, int max) {
        Object value = block.get(key);
        if (!(value instanceof String s) || s.isBlank()) {
            throw fail(id, "assessment." + key + " is required and must be text");
        }
        if (s.length() > max) {
            throw fail(id, "assessment." + key + " is longer than " + max + " characters");
        }
        return s.strip();
    }

    private static String complexity(String id, Map<?, ?> block, String key) {
        String s = requiredText(id, block, key, MAX_COMPLEXITY_CHARS);
        if (!s.contains("O(")) {
            throw fail(id, "assessment." + key + " must state a Big-O bound such as O(n)");
        }
        return s;
    }

    private static List<String> list(String id, Map<?, ?> block, String key, int min, int max, int maxChars) {
        Object value = block.get(key);
        if (!(value instanceof List<?> items)) {
            throw fail(id, "assessment." + key + " must be a list");
        }
        if (items.size() < min || items.size() > max) {
            throw fail(id, "assessment." + key + " needs " + min + " to " + max + " entries");
        }
        List<String> out = new ArrayList<>();
        for (Object item : items) {
            if (!(item instanceof String s) || s.isBlank()) {
                throw fail(id, "assessment." + key + " entries must be non-blank text");
            }
            if (s.length() > maxChars) {
                throw fail(id, "an assessment." + key + " entry is longer than " + maxChars + " characters");
            }
            out.add(s.strip());
        }
        return List.copyOf(out);
    }

    private static String text(Object o) {
        return o == null ? "" : o.toString();
    }

    private static IllegalStateException fail(String id, String message) {
        return new IllegalStateException("question " + id + ": " + message);
    }
}
