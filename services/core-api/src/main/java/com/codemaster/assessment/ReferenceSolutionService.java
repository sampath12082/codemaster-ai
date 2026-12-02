package com.codemaster.assessment;

import com.codemaster.catalog.Grading;
import com.codemaster.catalog.QuestionCatalog;
import com.codemaster.catalog.QuestionView;
import com.codemaster.runner.HttpCheck;
import com.codemaster.runner.TestCase;
import java.util.HashSet;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

/**
 * Returns the reference solution of a coding question to a learner who has passed it. The rule is enforced here,
 * not in the page: the answer is refused until the learner has a SUBMISSION_PASSED event for that question.
 * Only Java, Spring Boot and Python coding items have one; quiz and written questions never do.
 *
 * <p>A reference that quotes a hidden test value (its input or expected output, written as a whole token in the
 * code) would reveal that hidden case once served, so it is withheld for every learner. This is decided once, when
 * the service is built, from the catalog's hidden tests.
 */
@Service
public class ReferenceSolutionService {

    private static final Set<String> CODE_WORDS = Set.of("true", "false", "null");

    private final QuestionCatalog catalog;
    private final PassedSubmissionLedger ledger;
    private final Set<String> withheld;

    public ReferenceSolutionService(QuestionCatalog catalog, PassedSubmissionLedger ledger) {
        this.catalog = catalog;
        this.ledger = ledger;
        this.withheld = withheldIds(catalog);
    }

    public ReferenceSolution solutionFor(String userId, String questionId) {
        QuestionView view = catalog.find(questionId).orElseThrow(() -> new UnknownQuestionException(questionId));
        Optional<String> language = languageFor(view);
        String code = catalog.grading(questionId).map(Grading::referenceSolution).orElse(null);
        if (language.isEmpty() || code == null || code.isBlank() || withheld.contains(questionId)) {
            throw new NoReferenceException(questionId);
        }
        if (!ledger.hasPassed(userId, questionId)) {
            throw new NotPassedException(questionId);
        }
        return new ReferenceSolution(language.get(), code);
    }

    /** Ids of coding items whose reference is withheld because it quotes a hidden test value. */
    Set<String> withheldIds() {
        return withheld;
    }

    private static Set<String> withheldIds(QuestionCatalog catalog) {
        Set<String> ids = new HashSet<>();
        for (QuestionView view : catalog.list()) {
            if (languageFor(view).isEmpty()) {
                continue;
            }
            catalog.grading(view.id()).ifPresent(grading -> {
                String code = grading.referenceSolution();
                if (code != null && quotesHiddenValue(code, view.statement(), grading)) {
                    ids.add(view.id());
                }
            });
        }
        return Set.copyOf(ids);
    }

    /** True when a hidden input or expected value appears in the reference as a token the statement does not give. */
    static boolean quotesHiddenValue(String code, String statement, Grading grading) {
        for (TestCase test : grading.tests()) {
            if (test.hidden() && quotes(code, statement, test.input(), test.expectedOutput())) {
                return true;
            }
        }
        for (HttpCheck check : grading.httpChecks()) {
            if (!check.hidden()) {
                continue;
            }
            if (quotes(code, statement, check.body())) {
                return true;
            }
            for (Object value : check.expectJson().values()) {
                if (quotes(code, statement, String.valueOf(value))) {
                    return true;
                }
            }
        }
        return false;
    }

    private static boolean quotes(String code, String statement, String... values) {
        // Package and import lines name classes, not solution logic, so a value found there proves nothing.
        String body = code.lines()
                .filter(line -> !line.strip().startsWith("package ") && !line.strip().startsWith("import "))
                .collect(Collectors.joining("\n"));
        for (String value : values) {
            if (value == null) {
                continue;
            }
            String v = value.strip();
            // true, false and null are code words every solution uses, so they prove nothing.
            if (v.length() >= 3 && !CODE_WORDS.contains(v) && !statement.contains(v) && containsToken(body, v)) {
                return true;
            }
        }
        return false;
    }

    /** The value appears in the code as a whole token, not inside a longer word. */
    private static boolean containsToken(String code, String value) {
        return Pattern.compile("(?<![A-Za-z0-9_])" + Pattern.quote(value) + "(?![A-Za-z0-9_])").matcher(code).find();
    }

    /** Java for Java and Spring Boot items, Python for Python items. Other technologies have no reference here. */
    static Optional<String> languageFor(QuestionView view) {
        if (!"CODE".equals(view.answerMode())) {
            return Optional.empty();
        }
        return switch (view.technology()) {
            case "JAVA", "SPRING_BOOT" -> Optional.of("java");
            case "PYTHON" -> Optional.of("python");
            default -> Optional.empty();
        };
    }

    public static class UnknownQuestionException extends RuntimeException {
        public UnknownQuestionException(String id) {
            super("no question with id " + id);
        }
    }

    /** Refused until the learner has passed the question. Does not reveal the solution's existence in the message. */
    public static class NotPassedException extends RuntimeException {
        public NotPassedException(String id) {
            super("Pass this question with every test green to see one possible answer.");
        }
    }

    /** Quiz and written questions, coding items outside Java, Spring Boot and Python, and withheld references. */
    public static class NoReferenceException extends RuntimeException {
        public NoReferenceException(String id) {
            super("This question has no reference solution.");
        }
    }
}
