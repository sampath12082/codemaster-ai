package com.codemaster.practice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.progress.EventType;
import com.codemaster.progress.ProgressEvent;
import com.codemaster.runner.ContainerRunner;
import com.codemaster.runner.ExecutionResult;
import com.codemaster.runner.ExecutionSpec;
import com.codemaster.runner.SpringExecutionSpec;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Spring submissions go to the Spring runner with the item's requests, tokens and expectations. */
class AttemptServiceSpringTest {

    private static final Instant NOW = Instant.parse("2026-12-01T10:00:00Z");
    private static final String SPRING_001 = "spring-001-question-by-id";
    private static final String SPRING_010 = "spring-010-jwt-resource-server";
    private static final String CODE = "package com.codemaster.catalog;\n\npublic class Foo {}";

    private final List<ProgressEvent> recorded = new ArrayList<>();
    private final List<SpringExecutionSpec> specs = new ArrayList<>();
    private ExecutionResult next = completed(3, 0);

    private final ContainerRunner runner = new ContainerRunner() {
        @Override
        public ExecutionResult run(ExecutionSpec spec) {
            throw new AssertionError("Spring items must not go through the Java/Python path");
        }

        @Override
        public ExecutionResult runSpring(SpringExecutionSpec spec) {
            specs.add(spec);
            return next;
        }
    };

    private final AttemptService service = new AttemptService(
            QuestionCatalog.fromDirectory(Path.of("../../content"), true),
            runner, recorded::add, Clock.fixed(NOW, ZoneOffset.UTC));

    private static ExecutionResult completed(int passed, int failed) {
        return new ExecutionResult(ExecutionResult.Status.COMPLETED, true, passed, failed, 10, 0, "", "", List.of());
    }

    @Test
    void aPassingSpringSubmissionIsRecordedAsPassed() {
        var result = service.submit("alice", SPRING_001, CODE);

        assertThat(result.passedAll()).isTrue();
        assertThat(recorded).singleElement().satisfies(e -> assertThat(e.type()).isEqualTo(EventType.SUBMISSION_PASSED));
    }

    @Test
    void theSpecCarriesTheRequestsAndExpectationsInItemOrder() {
        service.submit("alice", SPRING_001, CODE);

        SpringExecutionSpec spec = specs.get(0);
        assertThat(spec.image()).isEqualTo(AttemptService.SPRING_IMAGE);
        assertThat(spec.code()).isEqualTo(CODE);
        assertThat(spec.requests()).extracting(r -> r.method() + " " + r.path()).containsExactly(
                "GET /api/v1/questions/1", "GET /api/v1/questions/999", "GET /api/v1/questions/abc");
        assertThat(spec.expectations()).extracting(e -> e.status()).containsExactly(200, 404, 400);
        assertThat(spec.expectations().get(0).json()).containsEntry("title", "Two Sum");
    }

    @Test
    void securityItemsUseTheSecurityImageAndSendOnlyTheRequestFields() {
        service.submit("alice", SPRING_010, CODE);

        SpringExecutionSpec spec = specs.get(0);
        assertThat(spec.image()).isEqualTo(AttemptService.SPRING_SECURITY_IMAGE);
        assertThat(spec.requests().get(0).authorization()).isNull();
        assertThat(spec.requests().get(1).authorization()).startsWith("Bearer ");
        // The third check's token is the literal bearer_token from the content, sent unchanged.
        assertThat(spec.requests().get(2).authorization()).startsWith("Bearer eyJhbGciOiJIUzI1NiJ9.");
        assertThat(spec.expectations().get(1).json()).containsEntry("user", "alice");
    }

    @Test
    void anInternalErrorIsReportedAndNothingIsRecorded() {
        next = new ExecutionResult(ExecutionResult.Status.INTERNAL_ERROR, false, 0, 3, 0, 0, "",
                "the grader image is not built", List.of());

        assertThatThrownBy(() -> service.submit("alice", SPRING_001, CODE))
                .isInstanceOf(AttemptService.GraderUnavailableException.class);
        assertThat(recorded).isEmpty();
    }

    @Test
    void aBlankSpringSubmissionIsRejectedBeforeAnyRun() {
        assertThatThrownBy(() -> service.submit("alice", SPRING_001, "  "))
                .isInstanceOf(AttemptService.InvalidSubmissionException.class);
        assertThat(specs).isEmpty();
    }
}
