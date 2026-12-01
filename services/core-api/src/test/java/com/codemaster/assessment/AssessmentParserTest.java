package com.codemaster.assessment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AssessmentParserTest {

    private static Map<String, Object> item(Map<String, Object> assessment) {
        Map<String, Object> raw = new HashMap<>();
        raw.put("id", "java-test");
        raw.put("assessment", assessment);
        return raw;
    }

    private static Map<String, Object> valid() {
        Map<String, Object> a = new HashMap<>();
        a.put("probes", "Per-key state across a stream of events.");
        a.put("concepts", List.of("maps", "counters"));
        a.put("time_complexity", "O(n)");
        a.put("space_complexity", "O(k)");
        a.put("edge_cases", List.of("A key that never repeats."));
        a.put("follow_ups", List.of("What if keys are sparse?"));
        return a;
    }

    @Test
    void a_complete_block_is_read() {
        AssessmentNotes notes = AssessmentParser.parse(item(valid()));

        assertThat(notes.probes()).isEqualTo("Per-key state across a stream of events.");
        assertThat(notes.concepts()).containsExactly("maps", "counters");
        assertThat(notes.timeComplexity()).isEqualTo("O(n)");
        assertThat(notes.spaceComplexity()).isEqualTo("O(k)");
        assertThat(notes.edgeCases()).containsExactly("A key that never repeats.");
        assertThat(notes.followUps()).containsExactly("What if keys are sparse?");
    }

    @Test
    void an_item_without_the_block_has_no_notes() {
        assertThat(AssessmentParser.parse(new HashMap<>(Map.of("id", "java-test")))).isNull();
    }

    @Test
    void unknown_keys_are_rejected_so_typos_do_not_pass_silently() {
        Map<String, Object> a = valid();
        a.put("solution", "public int f() { return 1; }");

        assertThatThrownBy(() -> AssessmentParser.parse(item(a)))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("unknown key solution");
    }

    @Test
    void a_complexity_without_big_o_is_rejected() {
        Map<String, Object> a = valid();
        a.put("time_complexity", "linear");

        assertThatThrownBy(() -> AssessmentParser.parse(item(a))).hasMessageContaining("Big-O");
    }

    @Test
    void lists_need_entries_within_their_limits() {
        Map<String, Object> none = valid();
        none.put("follow_ups", List.of());
        assertThatThrownBy(() -> AssessmentParser.parse(item(none))).hasMessageContaining("follow_ups");

        Map<String, Object> tooMany = valid();
        tooMany.put("concepts", List.of("a", "b", "c", "d", "e", "f", "g", "h", "i"));
        assertThatThrownBy(() -> AssessmentParser.parse(item(tooMany))).hasMessageContaining("concepts");
    }

    @Test
    void blank_or_overlong_text_is_rejected() {
        Map<String, Object> blank = valid();
        blank.put("probes", "   ");
        assertThatThrownBy(() -> AssessmentParser.parse(item(blank))).hasMessageContaining("probes");

        Map<String, Object> long_ = valid();
        long_.put("edge_cases", List.of("x".repeat(241)));
        assertThatThrownBy(() -> AssessmentParser.parse(item(long_))).hasMessageContaining("longer than 240");
    }

    @Test
    void the_block_must_be_a_mapping() {
        Map<String, Object> raw = new HashMap<>();
        raw.put("id", "java-test");
        raw.put("assessment", List.of("not a map"));

        assertThatThrownBy(() -> AssessmentParser.parse(raw)).hasMessageContaining("mapping");
    }
}
