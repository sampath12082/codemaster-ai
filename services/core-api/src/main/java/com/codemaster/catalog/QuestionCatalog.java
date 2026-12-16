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
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import com.codemaster.assessment.AssessmentNotes;
import com.codemaster.assessment.AssessmentParser;
import com.codemaster.quiz.QuizKey;
import com.codemaster.quiz.QuizParser;
import com.codemaster.quiz.QuizType;
import com.codemaster.runner.HttpCheck;
import com.codemaster.runner.SqlTest;
import com.codemaster.runner.TestCase;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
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
    private final Map<String, QuestionView> learnerById;
    private final Map<String, Grading> gradingById;
    private final Map<String, List<String>> hintsById;
    private final Map<String, QuizKey> quizById;
    private final Map<String, AssessmentNotes> assessmentById;
    private final byte[] summariesJson;
    private final String summariesEtag;

    public QuestionCatalog(
            @Value("${codemaster.content.dir:../../content}") String contentDir,
            @Value("${codemaster.content.include-drafts:false}") boolean includeDrafts) {
        Map<String, Loaded> loaded = load(Path.of(contentDir), includeDrafts);
        this.byId = loaded.entrySet().stream().collect(java.util.stream.Collectors.toUnmodifiableMap(
                Map.Entry::getKey, e -> e.getValue().view()));
        this.learnerById = loaded.entrySet().stream().collect(java.util.stream.Collectors.toUnmodifiableMap(
                Map.Entry::getKey, e -> withoutGiveaways(e.getValue().view(), e.getValue().quiz())));
        // The light list is serialised once here. Its ETag is a hash of those exact bytes, so a repeat load can
        // answer 304 until the content changes (a redeploy is the only way it can change).
        List<List<Object>> rows = learnerById.values().stream()
                .sorted(Comparator.comparing(QuestionView::id))
                .map(QuestionSummary::of)
                .map(QuestionSummary::row)
                .toList();
        try {
            this.summariesJson = JSON.writeValueAsBytes(Map.of("fields", QuestionSummary.FIELDS, "rows", rows));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("cannot serialise question summaries", e);
        }
        this.summariesEtag = "W/\"" + sha256Hex(summariesJson) + "\"";
        this.gradingById = loaded.entrySet().stream().collect(java.util.stream.Collectors.toUnmodifiableMap(
                Map.Entry::getKey, e -> e.getValue().grading()));
        this.hintsById = loaded.entrySet().stream().collect(java.util.stream.Collectors.toUnmodifiableMap(
                Map.Entry::getKey, e -> e.getValue().hints()));
        this.quizById = loaded.entrySet().stream().filter(e -> e.getValue().quiz() != null)
                .collect(java.util.stream.Collectors.toUnmodifiableMap(Map.Entry::getKey, e -> e.getValue().quiz()));
        this.assessmentById = loaded.entrySet().stream().filter(e -> e.getValue().assessment() != null)
                .collect(java.util.stream.Collectors.toUnmodifiableMap(
                        Map.Entry::getKey, e -> e.getValue().assessment()));
    }

    /**
     * Reviewer notes for a question (the after-assessment report). Served only through AssessmentService, and only
     * after the learner has submitted the question. Empty when the item has no assessment block.
     */
    public Optional<AssessmentNotes> assessment(String id) {
        return Optional.ofNullable(assessmentById.get(id));
    }

    /** All hints for a question, in release order. Learners only see them through the hint service. */
    public List<String> hints(String id) {
        return hintsById.getOrDefault(id, List.of());
    }

    /**
     * The answer key for a quiz question. Never serialised to learners. Empty for code and written questions.
     */
    public Optional<QuizKey> quiz(String id) {
        return Optional.ofNullable(quizById.get(id));
    }

    /**
     * Server-side grading data: hidden tests and the entry method. Never serialised to learners.
     * Only ever called by the attempt service, which runs the code.
     */
    public Optional<Grading> grading(String id) {
        return Optional.ofNullable(gradingById.get(id));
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

    /**
     * {@link #list()} as learners may see it. Use this and {@link #findForLearner} for anything sent out before an
     * answer; scoring and progress use the full views.
     */
    public List<QuestionView> listForLearner() {
        return learnerById.values().stream()
                .sorted(Comparator.comparing(QuestionView::id))
                .toList();
    }

    public Optional<QuestionView> findForLearner(String id) {
        return Optional.ofNullable(learnerById.get(id));
    }

    // A skill tag, objective or reference link often names the very word a fill-in-the-blank asks for
    // ("batch-processing", ".../batch/..."). Those entries are left out of the learner's copy.
    private static QuestionView withoutGiveaways(QuestionView view, QuizKey key) {
        if (key == null || key.type() != QuizType.FILL_BLANK) {
            return view;
        }
        List<Pattern> answers = key.acceptedAnswers().stream()
                .map(a -> Pattern.compile("(?<![\\w.])" + Pattern.quote(a) + "(?![\\w.])", Pattern.CASE_INSENSITIVE))
                .toList();
        java.util.function.Predicate<String> safe =
                text -> answers.stream().noneMatch(p -> p.matcher(text).find());
        return new QuestionView(view.id(), view.technology(), view.versions(), view.type(), view.difficulty(),
                view.title(), view.skills().stream().filter(safe).toList(),
                view.objectives().stream().filter(safe).toList(), view.statement(), view.signature(),
                view.constraints(), view.examples(), view.referenceLinks().stream().filter(safe).toList(),
                view.status(), view.answerMode(), view.timeLimitMinutes(), view.quiz());
    }

    /** The light list as JSON: the same bytes for every request, built once at startup. */
    public byte[] summariesJson() {
        return summariesJson;
    }

    /** The weak ETag of {@link #summariesJson()}. Weak because the body may be compressed in transit. */
    public String summariesEtag() {
        return summariesEtag;
    }

    private static String sha256Hex(byte[] bytes) {
        try {
            byte[] digest = java.security.MessageDigest.getInstance("SHA-256").digest(bytes);
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }

    private static final Set<String> PUBLIC_STATUSES = Set.of("PUBLISHED");
    private static final ObjectMapper JSON = new ObjectMapper();

    /** A parsed file: the learner view and the grading data, kept apart. */
    private record Loaded(QuestionView view, Grading grading, List<String> hints, QuizKey quiz,
            AssessmentNotes assessment) {
    }

    private static Map<String, Loaded> load(Path dir, boolean includeDrafts) {
        Map<String, Loaded> result = new java.util.LinkedHashMap<>();
        if (!Files.isDirectory(dir)) {
            throw new IllegalStateException("content directory not found: " + dir.toAbsolutePath());
        }
        try (Stream<Path> files = Files.walk(dir)) {
            for (Path file : files.filter(p -> p.toString().endsWith(".yml")).sorted().toList()) {
                Map<String, Object> raw = read(file);
                // Checked for every file, drafts included, so a malformed quiz stops startup.
                QuizKey quiz = QuizParser.parse(raw);
                // Checked for every file too, so a malformed assessment block stops startup.
                AssessmentNotes assessment = AssessmentParser.parse(raw);
                QuestionView view = toView(raw);
                boolean visible = PUBLIC_STATUSES.contains(view.status())
                        || (includeDrafts && "DRAFT".equals(view.status()));
                if (visible) {
                    Loaded entry = new Loaded(view, toGrading(raw, view), toHints(raw), quiz, assessment);
                    if (result.put(view.id(), entry) != null) {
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

    static List<String> toHints(Map<String, Object> raw) {
        return strings(raw.get("hints"));
    }

    /**
     * Hidden and sample tests with the entry method name taken from the signature. Spring MockMvc items keep
     * their checks as HTTP requests and expectations instead.
     */
    @SuppressWarnings("unchecked")
    static Grading toGrading(Map<String, Object> raw, QuestionView view) {
        String grader = str(raw.get("grader"));
        if (grader != null && grader.startsWith("spring-mockmvc")) {
            return new Grading(view.id(), view.technology(), null, List.of(), grader,
                    str(raw.get("reference_solution")),
                    httpChecks((List<Object>) raw.getOrDefault("tests", List.of())));
        }
        if ("sql-server-docker".equals(grader)) {
            return new Grading(view.id(), view.technology(), null, List.of(), grader,
                    str(raw.get("reference_solution")), List.of(), str(raw.get("setup")),
                    sqlTests((List<Object>) raw.getOrDefault("tests", List.of())));
        }
        List<TestCase> tests = new ArrayList<>();
        for (Object o : (List<Object>) raw.getOrDefault("tests", List.of())) {
            Map<String, Object> t = (Map<String, Object>) o;
            tests.add(new TestCase(str(t.get("args")), str(t.get("expected")),
                    Boolean.TRUE.equals(t.get("hidden"))));
        }
        String signature = view.signature() == null ? "" : view.signature();
        Matcher m = Pattern.compile("(\\w+)\\s*\\(").matcher(signature);
        String entry = m.find() ? m.group(1) : null;
        return new Grading(view.id(), view.technology(), entry, List.copyOf(tests),
                grader, str(raw.get("reference_solution")), List.of());
    }

    /** The expected rows of a SQL item. Cells are compared as the text sqlcmd prints, so null is NULL. */
    @SuppressWarnings("unchecked")
    static List<SqlTest> sqlTests(List<Object> tests) {
        List<SqlTest> found = new ArrayList<>();
        for (Object o : tests) {
            Map<String, Object> t = (Map<String, Object>) o;
            if (!(t.get("rows") instanceof List<?> rows)) {
                throw new IllegalStateException("SQL test without rows: " + t);
            }
            List<List<String>> cells = rows.stream()
                    .map(row -> ((List<Object>) row).stream().map(c -> c == null ? "NULL" : c.toString()).toList())
                    .toList();
            found.add(new SqlTest(cells, Boolean.TRUE.equals(t.get("ordered")), Boolean.TRUE.equals(t.get("hidden"))));
        }
        return List.copyOf(found);
    }

    /** The MockMvc checks of a spring-mockmvc item, read with the keys scripts/validate-content.py uses. */
    @SuppressWarnings("unchecked")
    static List<HttpCheck> httpChecks(List<Object> tests) {
        List<HttpCheck> checks = new ArrayList<>();
        for (Object o : tests) {
            Map<String, Object> t = (Map<String, Object>) o;
            Object status = t.get("expect_status");
            if (!(status instanceof Number)) {
                throw new IllegalStateException("spring test without expect_status: " + t);
            }
            Map<String, Object> json = t.get("expect_json") == null ? Map.of()
                    : (Map<String, Object>) t.get("expect_json");
            checks.add(new HttpCheck(str(t.get("method")), str(t.get("path")), bodyText(t.get("body")),
                    str(t.get("basic_auth")), str(t.get("bearer_subject")), str(t.get("bearer_token")),
                    ((Number) status).intValue(), json, Boolean.TRUE.equals(t.get("hidden"))));
        }
        return List.copyOf(checks);
    }

    /** A body is JSON text. A string is used as written, and anything else is serialised. */
    private static String bodyText(Object body) {
        if (body == null || body instanceof String) {
            return (String) body;
        }
        try {
            return JSON.writeValueAsString(body);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("body is not representable as JSON: " + body, e);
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
        String id = str(raw.get("id"));
        String technology = str(raw.get("technology"));
        String difficulty = str(raw.get("difficulty"));
        boolean writtenAnswer = "manual-review".equals(str(raw.get("grader")));
        boolean quiz = "quiz".equals(str(raw.get("grader")));
        String quizType = quiz ? str(raw.get("type")) : null;
        int timeLimit;
        try {
            Integer override = TimeLimits.parseOverride(raw.get("time_limit_minutes"));
            timeLimit = quiz
                    ? TimeLimits.effectiveForQuiz(override, quizType)
                    : TimeLimits.effective(override, technology, difficulty, writtenAnswer);
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("question " + id + ": " + e.getMessage(), e);
        }
        return new QuestionView(
                id,
                technology,
                strings(raw.get("versions")),
                str(raw.get("type")),
                difficulty,
                str(raw.get("title")),
                strings(raw.get("skills")),
                strings(raw.get("objectives")),
                str(raw.get("statement")),
                str(raw.get("signature")),
                strings(raw.get("constraints")),
                examples,
                strings(raw.get("reference_links")),
                str(raw.get("status")),
                writtenAnswer ? "WRITTEN" : quiz ? "QUIZ" : "CODE",
                timeLimit,
                QuizParser.view(raw));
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
