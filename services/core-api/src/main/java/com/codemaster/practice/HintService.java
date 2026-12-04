package com.codemaster.practice;

import com.codemaster.catalog.QuestionCatalog;
import java.util.List;
import org.springframework.stereotype.Service;

/**
 * Hints on demand. A learner can ask for hints whenever they want, up to {@link #MAX_HINTS} per question
 * (fewer when the question has fewer). The page reveals them one press at a time. Hints are never the answer
 * key, and nothing extra is stored.
 */
@Service
public class HintService {

    /** The most hints one question shows. */
    public static final int MAX_HINTS = 5;

    private final QuestionCatalog catalog;

    public HintService(QuestionCatalog catalog) {
        this.catalog = catalog;
    }

    /** {@code totalHints} and {@code released} are both the number the learner may see: min(5, hints written). */
    public record HintState(String questionId, int totalHints, int released, List<String> hints) {
    }

    public HintState hintsFor(String userId, String questionId) {
        if (catalog.find(questionId).isEmpty()) {
            throw new AttemptService.QuestionNotFoundException(questionId);
        }
        List<String> all = catalog.hints(questionId);
        int available = Math.min(MAX_HINTS, all.size());
        return new HintState(questionId, available, available, List.copyOf(all.subList(0, available)));
    }
}
