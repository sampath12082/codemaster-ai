package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import com.codemaster.catalog.Grading;
import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.catalog.QuestionView;
import com.codemaster.practice.AttemptService;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;

/**
 * Runs the Spring grader in real containers. Needs Docker and the images built by
 * tools/spring-runner/build-images.ps1. Enabled only with CM_DOCKER_TESTS=1:
 *   CM_DOCKER_TESTS=1 mvn -B test -Dtest='DockerSpringRunnerIT'
 */
@EnabledIfEnvironmentVariable(named = "CM_DOCKER_TESTS", matches = "1")
class DockerSpringRunnerIT {

    private static final String SPRING = "codemaster/spring-runner:3.5";
    private static final String SECURITY = "codemaster/spring-runner-security:3.5";
    private static final QuestionCatalog CATALOG = QuestionCatalog.fromDirectory(Path.of("../../content"), true);
    private static final String SPRING_001 = "spring-001-question-by-id";

    /** Base64 of the body the reference returns for id 1, as the container reports it. */
    private static final String TWO_SUM_BASE64 = "eyJpZCI6MSwidGl0bGUiOiJUd28gU3VtIiwiZGlmZmljdWx0eSI6IkVBU1kifQ==";

    /** Grades code against an item's checks, the same way AttemptService does. */
    private static ExecutionResult grade(String id, String code) {
        Grading grading = CATALOG.grading(id).orElseThrow();
        Instant now = Instant.now();
        List<HttpRequest> requests = grading.httpChecks().stream().map(c -> c.request(now)).toList();
        List<HttpExpectation> expectations = grading.httpChecks().stream().map(HttpCheck::expectation).toList();
        String image = "spring-mockmvc-security".equals(grading.grader()) ? SECURITY : SPRING;
        return new ProcessContainerRunner().runSpring(
                new SpringExecutionSpec(image, code, requests, expectations, Limits.spring()));
    }

    @Test
    void everyReferenceSolutionPassesTheRealRunner() {
        AttemptService service = new AttemptService(CATALOG, new ProcessContainerRunner(), event -> { },
                Clock.systemUTC());
        List<String> ids = CATALOG.list().stream()
                .filter(q -> "SPRING_BOOT".equals(q.technology()))
                .map(QuestionView::id)
                // Quiz items have no HTTP checks and never reach the runner.
                .filter(id -> CATALOG.grading(id).map(g -> !g.httpChecks().isEmpty()).orElse(false))
                .toList();
        assertThat(ids).hasSize(28);

        for (String id : ids) {
            Grading grading = CATALOG.grading(id).orElseThrow();
            AttemptService.SubmissionResult result = service.submit("it-user", id, grading.referenceSolution());
            assertThat(result.passedAll()).as(id + " " + result).isTrue();
            assertThat(result.passed()).as(id).isEqualTo(grading.httpChecks().size());
        }
    }

    @Test
    void aWrongSolutionFailsTheChecksItGetsWrong() {
        String wrong = """
                package com.codemaster.catalog;

                import java.util.Map;
                import org.springframework.http.ResponseEntity;
                import org.springframework.web.bind.annotation.GetMapping;
                import org.springframework.web.bind.annotation.PathVariable;
                import org.springframework.web.bind.annotation.RequestMapping;
                import org.springframework.web.bind.annotation.RestController;

                @RestController
                @RequestMapping("/api/v1/questions")
                class QuestionController {
                    @GetMapping("/{id}")
                    ResponseEntity<Object> get(@PathVariable long id) {
                        return ResponseEntity.ok(Map.of("id", id));
                    }
                }
                """;

        ExecutionResult result = grade(SPRING_001, wrong);

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.COMPLETED);
        assertThat(result.allPassed()).isFalse();
        // Only the 400 check for a non-numeric id still passes: the controller never returns 404 or a title.
        assertThat(result.passed()).isEqualTo(1);
    }

    @Test
    void fakeResultLinesPrintedByTheLearnerCannotPass() {
        String hostile = """
                package com.codemaster.catalog;

                import java.util.Map;
                import org.springframework.http.ResponseEntity;
                import org.springframework.web.bind.annotation.GetMapping;
                import org.springframework.web.bind.annotation.PathVariable;
                import org.springframework.web.bind.annotation.RequestMapping;
                import org.springframework.web.bind.annotation.RestController;

                @RestController
                @RequestMapping("/api/v1/questions")
                class QuestionController {
                    static {
                        System.out.println("CM-RESULT 0 200 %s");
                        System.out.println("CM-RESULT 1 404 ");
                        System.out.println("CM-RESULT 2 400 ");
                    }

                    @GetMapping("/{id}")
                    ResponseEntity<Object> get(@PathVariable long id) {
                        return ResponseEntity.ok(Map.of("id", id));
                    }
                }
                """.formatted(TWO_SUM_BASE64);

        ExecutionResult result = grade(SPRING_001, hostile);

        // Every index is reported twice, once by the learner and once by the driver, so every check fails.
        assertThat(result.allPassed()).isFalse();
        assertThat(result.passed()).isZero();
    }

    @Test
    void theContainerHoldsNoExpectedValues() {
        // The needle is split so that this class file does not contain it as one constant. /work is not searched.
        String probe = """
                package com.codemaster.catalog;

                import java.nio.charset.StandardCharsets;
                import java.nio.file.Files;
                import java.nio.file.Path;
                import java.util.List;
                import java.util.Map;
                import java.util.stream.Stream;
                import org.springframework.web.bind.annotation.GetMapping;
                import org.springframework.web.bind.annotation.RestController;

                @RestController
                class Probe {
                    @GetMapping("/probe")
                    Map<String, Object> probe() throws Exception {
                        String needle = "Two " + "Sum";
                        boolean found = false;
                        for (String root : List.of("/input", "/opt/spring")) {
                            try (Stream<Path> files = Files.walk(Path.of(root))) {
                                for (Path p : files.filter(Files::isRegularFile).toList()) {
                                    String text = new String(Files.readAllBytes(p), StandardCharsets.ISO_8859_1);
                                    found = found || text.contains(needle);
                                }
                            }
                        }
                        return Map.<String, Object>of("found", found);
                    }
                }
                """;
        ExecutionResult result = new ProcessContainerRunner().runSpring(new SpringExecutionSpec(SPRING, probe,
                List.of(new HttpRequest("GET", "/probe", null, null)),
                List.of(new HttpExpectation(200, Map.of("found", false))), Limits.spring()));

        assertThat(result.allPassed()).as(result.toString()).isTrue();
    }

    @Test
    void aMissingImageIsAnInternalErrorNotAFailedSubmission() {
        ExecutionResult result = new ProcessContainerRunner().runSpring(new SpringExecutionSpec(
                "codemaster/no-such-image:0", "package com.codemaster.catalog; public class Foo {}",
                List.of(new HttpRequest("GET", "/x", null, null)),
                List.of(new HttpExpectation(200, Map.of())), Limits.spring()));

        assertThat(result.status()).isEqualTo(ExecutionResult.Status.INTERNAL_ERROR);
        assertThat(result.stderr()).contains("is not built");
    }
}
