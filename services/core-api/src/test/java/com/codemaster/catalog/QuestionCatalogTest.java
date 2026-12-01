package com.codemaster.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.regex.Pattern;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class QuestionCatalogTest {

    /** Maven runs tests from services/core-api, so the shared content directory is two levels up. */
    private static final Path CONTENT = Path.of("../../content");

    @Test
    void every_shared_content_item_is_published() throws Exception {
        long files;
        try (var paths = Files.walk(CONTENT)) {
            files = paths.filter(p -> p.toString().endsWith(".yml")).count();
        }
        assertThat(QuestionCatalog.fromDirectory(CONTENT, false).list()).hasSize((int) files).isNotEmpty();
    }

    @Test
    void drafts_are_hidden_unless_explicitly_included(@TempDir Path dir) throws Exception {
        String published = Files.readString(CONTENT.resolve("java/java-004-two-sum.yml"));
        Files.writeString(dir.resolve("draft.yml"), published.replace("status: PUBLISHED", "status: DRAFT"));

        assertThat(QuestionCatalog.fromDirectory(dir, false).list()).isEmpty();
        assertThat(QuestionCatalog.fromDirectory(dir, true).list()).hasSize(1);
    }

    @Test
    void views_expose_statements_and_examples_but_no_tests_or_solutions() {
        QuestionCatalog catalog = QuestionCatalog.fromDirectory(CONTENT, true);

        QuestionView view = catalog.find("java-004-two-sum").orElseThrow();

        assertThat(view.statement()).isNotBlank();
        assertThat(view.examples()).isNotEmpty();
        Set<String> fields = Arrays.stream(QuestionView.class.getRecordComponents())
                .map(c -> c.getName())
                .collect(Collectors.toSet());
        assertThat(fields).doesNotContain("tests", "referenceSolution", "hints");
    }

    @Test
    void hidden_test_values_do_not_appear_in_any_served_view() throws Exception {
        // Hidden test arguments are read from the YAML for each item and must not appear in the public view.
        QuestionCatalog catalog = QuestionCatalog.fromDirectory(CONTENT, true);
        for (QuestionView view : catalog.list()) {
            String served = view.toString();
            Path file = Files.walk(CONTENT).filter(p -> p.getFileName().toString().equals(view.id() + ".yml"))
                    .findFirst().orElseThrow();
            String yaml = Files.readString(file);
            for (String line : yaml.split("\n")) {
                if (line.contains("hidden: true")) {
                    String args = line.replaceAll(".*args: \"([^\"]*)\".*", "$1");
                    if (!args.equals(line) && !args.isBlank()) {
                        // Whole-token match, so 1000 inside a public 100000 is not a leak.
                        Pattern token = Pattern.compile("(?<![\\w.])" + Pattern.quote(args) + "(?![\\w.])");
                        assertThat(token.matcher(served).find()).as("hidden arg %s in %s", args, view.id()).isFalse();
                    }
                }
            }
        }
    }

    @Test
    void views_carry_the_default_time_limit_when_the_file_has_no_override() {
        QuestionView java = QuestionCatalog.fromDirectory(CONTENT, true).find("java-004-two-sum").orElseThrow();

        assertThat(java.timeLimitMinutes()).isEqualTo(10);
    }

    @Test
    void an_override_in_the_yaml_is_served_as_the_time_limit(@TempDir Path dir) throws Exception {
        String published = Files.readString(CONTENT.resolve("java/java-004-two-sum.yml"));
        Files.writeString(dir.resolve("override.yml"),
                published.replace("status: PUBLISHED", "status: PUBLISHED\ntime_limit_minutes: 25"));

        assertThat(QuestionCatalog.fromDirectory(dir, false).find("java-004-two-sum").orElseThrow()
                .timeLimitMinutes()).isEqualTo(25);
    }

    @Test
    void an_invalid_override_stops_the_catalog_and_names_the_question(@TempDir Path dir) throws Exception {
        String published = Files.readString(CONTENT.resolve("java/java-004-two-sum.yml"));
        Files.writeString(dir.resolve("bad.yml"),
                published.replace("status: PUBLISHED", "status: PUBLISHED\ntime_limit_minutes: 200"));

        assertThatThrownBy(() -> QuestionCatalog.fromDirectory(dir, false))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("java-004-two-sum")
                .hasMessageContaining("1 to 180");
    }

    @Test
    void unknownIdIsEmpty() {
        assertThat(QuestionCatalog.fromDirectory(CONTENT, true).find("nope")).isEmpty();
    }

    @Test
    void missingDirectoryFailsFast() {
        assertThatThrownBy(() -> QuestionCatalog.fromDirectory(Path.of("does-not-exist"), true))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("content directory not found");
    }
}
