package com.codemaster.quiz;

import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.catalog.QuestionView;
import com.codemaster.practice.AttemptService;
import com.codemaster.progress.Difficulty;
import com.codemaster.progress.EventType;
import com.codemaster.progress.ProgressEvent;
import com.codemaster.progress.ProgressRecorder;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.Clock;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Grades quiz submissions on the server, with no container. The result goes to the same progress recorder,
 * with the same event types, as a code submission, so progress and the interview score need no special case.
 */
@Service
public class QuizService {

    private final QuestionCatalog catalog;
    private final ProgressRecorder recorder;
    private final Clock clock;

    public QuizService(QuestionCatalog catalog, ProgressRecorder recorder, Clock clock) {
        this.catalog = catalog;
        this.recorder = recorder;
        this.clock = clock;
    }

    /** True when the question is a quiz item, so the submission must carry an answer rather than code. */
    public boolean handles(String questionId) {
        return catalog.quiz(questionId).isPresent();
    }

    @Transactional
    public QuizSubmissionResult submit(String userId, String questionId, JsonNode answer) {
        QuizKey key = catalog.quiz(questionId)
                .orElseThrow(() -> new AttemptService.QuestionNotFoundException(questionId));
        QuestionView view = catalog.find(questionId)
                .orElseThrow(() -> new AttemptService.QuestionNotFoundException(questionId));

        boolean correct = QuizGrader.grade(key, answer);

        recorder.record(new ProgressEvent(userId,
                correct ? EventType.SUBMISSION_PASSED : EventType.SUBMISSION_FAILED,
                questionId, view.skills().get(0), null, Difficulty.valueOf(view.difficulty()), null, clock.instant()));
        List<String> correctAnswers = key.correctAnswers();
        return new QuizSubmissionResult(correct ? "CORRECT" : "INCORRECT", correct, correct ? 1 : 0,
                correct ? 0 : 1, List.of(), correct, correctAnswers, key.explanation());
    }
}
