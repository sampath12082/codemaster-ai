package com.codemaster.practice;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.progress.EventType;
import com.codemaster.progress.ProgressEvent;
import com.codemaster.progress.ProgressRecorder;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class WrittenAnswerServiceTest {

    private static final String MANUAL = """
            id: aws-900-manual
            technology: AWS
            versions: ["CURRENT"]
            type: SCENARIO
            difficulty: MEDIUM
            title: Manual Item
            skills: [sqs]
            statement: Explain redrive.
            constraints: []
            examples: []
            hints: []
            reference_solution: |
              Model answer: use a dead-letter queue.
            grader: manual-review
            status: PUBLISHED
            """;

    private static final String CODE = """
            id: java-900-code
            technology: JAVA
            versions: ["21"]
            type: CODING
            difficulty: EASY
            title: Code Item
            skills: [loops]
            signature: "int f(int x)"
            statement: Return x.
            constraints: []
            examples: []
            hints: []
            tests:
              - { args: "1", expected: "1", hidden: false }
            reference_solution: |
              class Solution {}
            grader: java-driver
            status: PUBLISHED
            """;

    private static final Instant NOW = Instant.parse("2026-11-30T04:00:00Z");

    @TempDir
    Path content;

    private final Map<Long, WrittenAnswerStore.Stored> rows = new HashMap<>();
    private final List<ProgressEvent> events = new ArrayList<>();
    private WrittenAnswerService service;

    @BeforeEach
    void setUp() throws Exception {
        Files.writeString(content.resolve("manual.yml"), MANUAL);
        Files.writeString(content.resolve("code.yml"), CODE);
        QuestionCatalog catalog = new QuestionCatalog(content.toString(), false);
        WrittenAnswerStore store = new WrittenAnswerStore() {
            private long next = 1;

            @Override
            public long insert(String userId, String questionId, String body, Instant submittedAt) {
                long id = next++;
                rows.put(id, new WrittenAnswerStore.Stored(id, userId, questionId, null));
                return id;
            }

            @Override
            public Optional<WrittenAnswerStore.Stored> find(long id) {
                return Optional.ofNullable(rows.get(id));
            }

            @Override
            public boolean markReviewed(long id, SelfVerdict verdict, Instant reviewedAt) {
                WrittenAnswerStore.Stored row = rows.get(id);
                if (row == null || row.verdict() != null) {
                    return false;
                }
                rows.put(id, new WrittenAnswerStore.Stored(id, row.userId(), row.questionId(), verdict));
                return true;
            }
        };
        ProgressRecorder recorder = events::add;
        Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
        service = new WrittenAnswerService(catalog, store, recorder, clock);
    }

    @Test
    void submitReturnsTheModelAnswerOnlyAfterTheLearnerHasAnswered() {
        WrittenAnswerService.SubmittedAnswer submitted = service.submit("alice", "aws-900-manual", "My answer");

        assertThat(submitted.answerId()).isPositive();
        assertThat(submitted.modelAnswer()).contains("dead-letter queue");
    }

    @Test
    void metCountsAsAPassAndIsRecordedAgainstTheSkill() {
        long id = service.submit("alice", "aws-900-manual", "My answer").answerId();

        service.selfReview("alice", id, SelfVerdict.MET);

        assertThat(events).hasSize(1);
        assertThat(events.get(0).type()).isEqualTo(EventType.SUBMISSION_PASSED);
        assertThat(events.get(0).skillId()).isEqualTo("sqs");
        assertThat(events.get(0).questionId()).isEqualTo("aws-900-manual");
    }

    @Test
    void partlyMetAndNotMetCountAsFailures() {
        long partly = service.submit("alice", "aws-900-manual", "a").answerId();
        long not = service.submit("alice", "aws-900-manual", "b").answerId();

        service.selfReview("alice", partly, SelfVerdict.PARTLY_MET);
        service.selfReview("alice", not, SelfVerdict.NOT_MET);

        assertThat(events).extracting(ProgressEvent::type)
                .containsExactly(EventType.SUBMISSION_FAILED, EventType.SUBMISSION_FAILED);
    }

    @Test
    void anAnswerCanBeReviewedOnlyOnce() {
        long id = service.submit("alice", "aws-900-manual", "a").answerId();
        service.selfReview("alice", id, SelfVerdict.MET);

        assertThatThrownBy(() -> service.selfReview("alice", id, SelfVerdict.NOT_MET))
                .isInstanceOf(WrittenAnswerService.AlreadyReviewedException.class);
        assertThat(events).hasSize(1);
    }

    @Test
    void anotherLearnersAnswerLooksLikeNotFound() {
        long id = service.submit("alice", "aws-900-manual", "a").answerId();

        assertThatThrownBy(() -> service.selfReview("mallory", id, SelfVerdict.MET))
                .isInstanceOf(WrittenAnswerService.AnswerNotFoundException.class);
        assertThat(events).isEmpty();
    }

    @Test
    void codeQuestionsCannotBeAnsweredInWriting() {
        assertThatThrownBy(() -> service.submit("alice", "java-900-code", "text"))
                .isInstanceOf(AttemptService.UnsupportedQuestionException.class);
    }

    @Test
    void blankAndOversizedAnswersAreRejected() {
        assertThatThrownBy(() -> service.submit("alice", "aws-900-manual", "   "))
                .isInstanceOf(AttemptService.InvalidSubmissionException.class);
        assertThatThrownBy(() -> service.submit("alice", "aws-900-manual",
                "x".repeat(WrittenAnswerService.MAX_ANSWER_CHARS + 1)))
                .isInstanceOf(AttemptService.InvalidSubmissionException.class);
    }
}
