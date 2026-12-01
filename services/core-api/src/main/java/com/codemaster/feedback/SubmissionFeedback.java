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

    private SubmissionFeedback() {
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
