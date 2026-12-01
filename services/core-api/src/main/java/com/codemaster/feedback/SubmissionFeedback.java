package com.codemaster.feedback;

import com.codemaster.runner.CompileIssue;
import com.codemaster.runner.ExecutionResult;
import com.codemaster.runner.Language;
import com.codemaster.runner.TestReport;
import java.util.ArrayList;
import java.util.List;

/**
 * Builds what the learner sees after a run. Hidden tests are turned into an outcome label and a number, and
 * nothing else: the mapping below never reads their input, value or error, even when the runner filled them
 * in by mistake, so a hidden value cannot reach a response.
 */
public final class SubmissionFeedback {

    /** A compile error in the learner's code, with the advice for it. */
    public record CompileIssueView(int line, int column, String message, List<String> details, String sourceLine,
                                   String title, String explanation, String fix) {
    }

    /**
     * One test. Visible tests carry their details. Hidden tests carry only the number and the outcome label.
     * {@code error} is the exception class and message, shortened, and {@code line} is the learner's line.
     */
    public record TestView(boolean hidden, int number, String outcome, String input, String expected, String actual,
                           String error, Integer line, String explanation) {
    }

    /** A compiler error position for the editor to underline. Line and column count from 1; 0 is unknown. */
    public record Diagnostic(int line, int column, String message) {
    }

    /**
     * The result of a custom-input run: the learner's own output or error, with its line. Nothing hidden is
     * here: the container held only the learner's code and the input they typed.
     */
    public record CustomRunResult(String status, String output, String error, Integer line, String explanation,
                                  List<CompileIssueView> compileIssues, List<Diagnostic> diagnostics,
                                  List<String> compileMessages, Explanations.Notice notice) {
    }

    private SubmissionFeedback() {
    }

    public static List<Diagnostic> diagnostics(List<CompileIssue> issues) {
        List<Diagnostic> found = new ArrayList<>();
        for (CompileIssue issue : issues) {
            found.add(new Diagnostic(issue.line(), issue.column(), issue.message()));
        }
        return found;
    }

    public static CustomRunResult custom(ExecutionResult result, Language language, int timeoutSeconds) {
        TestReport report = result.testReports().stream().filter(r -> !r.hidden()).findFirst().orElse(null);
        String error = null;
        Integer line = null;
        String explanation = null;
        String output = null;
        if (report != null) {
            output = report.actual();
            if (report.errorType() != null) {
                error = report.errorType() + (report.errorMessage() == null || report.errorMessage().isEmpty()
                        ? "" : ": " + report.errorMessage());
                explanation = Explanations.runtime(language, report.errorType(), report.errorMessage()).explanation();
                line = report.line() > 0 ? report.line() : null;
            }
        }
        return new CustomRunResult(result.status().name(), output, error, line, explanation,
                compileIssues(result.compileIssues(), language), diagnostics(result.compileIssues()),
                result.compileMessages(), notice(result, timeoutSeconds));
    }

    public static List<CompileIssueView> compileIssues(List<CompileIssue> issues, Language language) {
        List<CompileIssueView> views = new ArrayList<>();
        for (CompileIssue issue : issues) {
            Explanations.Advice advice = Explanations.compile(language, issue.message());
            views.add(new CompileIssueView(issue.line(), issue.column(), issue.message(), issue.details(),
                    issue.sourceLine(), advice.title(), advice.explanation(), advice.fix()));
        }
        return views;
    }

    public static List<TestView> tests(List<TestReport> reports, Language language) {
        List<TestView> views = new ArrayList<>();
        for (TestReport report : reports) {
            String outcome = report.outcome().label();
            if (report.hidden()) {
                views.add(new TestView(true, report.number(), outcome, null, null, null, null, null, null));
                continue;
            }
            String error = report.errorType() == null ? null
                    : report.errorType() + (report.errorMessage() == null || report.errorMessage().isEmpty()
                    ? "" : ": " + report.errorMessage());
            String explanation = report.errorType() == null ? null
                    : Explanations.runtime(language, report.errorType(), report.errorMessage()).explanation();
            views.add(new TestView(false, report.number(), outcome, report.input(), report.expected(),
                    report.actual(), error, report.line() > 0 ? report.line() : null, explanation));
        }
        return views;
    }

    /** The run-level notice, or null when the run completed and every test reported. */
    public static Explanations.Notice notice(ExecutionResult result, int timeoutSeconds) {
        Explanations.Notice status = Explanations.status(result.status().name(), timeoutSeconds);
        if (status != null) {
            return status;
        }
        boolean stopped = result.testReports().stream()
                .anyMatch(r -> r.outcome() == TestReport.Outcome.DID_NOT_FINISH
                        && result.status() == ExecutionResult.Status.COMPLETED);
        return stopped ? Explanations.stoppedEarly() : null;
    }
}
