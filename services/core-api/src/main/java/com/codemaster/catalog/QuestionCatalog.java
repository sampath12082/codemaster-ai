package com.codemaster.catalog;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.yaml.snakeyaml.Yaml;

/**
 * Loads question YAML files from the content directory at startup (design section 5, content pipeline).
 * Only statements, examples and metadata are kept for learners. Tests and reference solutions are
 * read to check the file and then dropped.
 */
@Component
public class QuestionCatalog {

    private final Map<String, QuestionView> byId;

    public QuestionCatalog(
            @Value("${codemaster.content.dir:../../content}") String contentDir,
            @Value("${codemaster.content.include-drafts:false}") boolean includeDrafts) {
        this.byId = load(Path.of(contentDir), includeDrafts);
    }

    /** For tests and tools: builds the catalog from a directory without Spring. */
    public static QuestionCatalog fromDirectory(Path dir, boolean includeDrafts) {
        return new QuestionCatalog(dir.toString(), includeDrafts);
    }

    public List<QuestionView> list() {
        return byId.values().stream()
                .sorted(Comparator.comparing(QuestionView::id))
                .toList();
    }

    public Optional<QuestionView> find(String id) {
        return Optional.ofNullable(byId.get(id));
    }

    private static final Set<String> PUBLIC_STATUSES = Set.of("PUBLISHED");

    private static Map<String, QuestionView> load(Path dir, boolean includeDrafts) {
        Map<String, QuestionView> result = new java.util.LinkedHashMap<>();
        if (!Files.isDirectory(dir)) {
            throw new IllegalStateException("content directory not found: " + dir.toAbsolutePath());
        }
        try (Stream<Path> files = Files.walk(dir)) {
            for (Path file : files.filter(p -> p.toString().endsWith(".yml")).sorted().toList()) {
                Map<String, Object> raw = read(file);
                QuestionView view = toView(raw);
                boolean visible = PUBLIC_STATUSES.contains(view.status())
                        || (includeDrafts && "DRAFT".equals(view.status()));
                if (visible) {
                    if (result.put(view.id(), view) != null) {
                        throw new IllegalStateException("duplicate question id " + view.id());
                    }
                }
            }
        } catch (IOException e) {
            throw new IllegalStateException("cannot read content under " + dir, e);
        }
        return Map.copyOf(result);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> read(Path file) throws IOException {
        try (InputStream in = Files.newInputStream(file)) {
            return new Yaml().load(new String(in.readAllBytes(), StandardCharsets.UTF_8));
        }
    }

    @SuppressWarnings("unchecked")
    static QuestionView toView(Map<String, Object> raw) {
        List<QuestionView.Example> examples = new ArrayList<>();
        for (Object o : (List<Object>) raw.getOrDefault("examples", List.of())) {
            Map<String, Object> ex = (Map<String, Object>) o;
            examples.add(new QuestionView.Example(
                    str(ex.get("input")), str(ex.get("output")), str(ex.get("explanation"))));
        }
        return new QuestionView(
                str(raw.get("id")),
                str(raw.get("technology")),
                strings(raw.get("versions")),
                str(raw.get("type")),
                str(raw.get("difficulty")),
                str(raw.get("title")),
                strings(raw.get("skills")),
                strings(raw.get("objectives")),
                str(raw.get("statement")),
                str(raw.get("signature")),
                strings(raw.get("constraints")),
                examples,
                strings(raw.get("reference_links")),
                str(raw.get("status")));
    }

    private static String str(Object o) {
        return o == null ? null : o.toString();
    }

    private static List<String> strings(Object o) {
        if (o == null) {
            return List.of();
        }
        return ((List<?>) o).stream().map(String::valueOf).toList();
    }
}
