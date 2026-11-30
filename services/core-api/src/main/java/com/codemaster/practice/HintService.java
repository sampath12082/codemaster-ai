package com.codemaster.practice;

import com.codemaster.catalog.QuestionCatalog;
import java.util.List;
import org.springframework.stereotype.Service;

/**
 * Releases hints one at a time. Hint n unlocks after n failed submissions on the question
 * (design: hints are released progressively). Nothing extra is stored.
 */
@Service
public class HintService {

    private final QuestionCatalog catalog;
    private final FailureCounts failures;

    public HintService(QuestionCatalog catalog, FailureCounts failures) {
        this.catalog = catalog;
        this.failures = failures;
    }

    public record HintState(String questionId, int totalHints, long failedSubmissions,
                            int released, List<String> hints) {
    }

    public HintState hintsFor(String userId, String questionId) {
        if (catalog.find(questionId).isEmpty()) {
            throw new AttemptService.QuestionNotFoundException(questionId);
        }
        List<String> all = catalog.hints(questionId);
        long failed = failures.failures(userId, questionId);
        int released = (int) Math.min(failed, all.size());
        return new HintState(questionId, all.size(), failed, released, all.subList(0, released));
    }
}
