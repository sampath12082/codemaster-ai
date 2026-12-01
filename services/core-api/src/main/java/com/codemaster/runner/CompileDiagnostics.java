package com.codemaster.runner;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Turns compiler output into issues located in the learner's own code. Only the learner's file is ever
 * compiled while its output is read here, so nothing from the driver can appear in these messages.
 */
final class CompileDiagnostics {

    private static final Pattern JAVAC_ERROR = Pattern.compile("^Solution\\.java:(\\d+): error: (.*)$");
    private static final Pattern CARET = Pattern.compile("^\\s*\\^\\s*$");
    private static final Pattern SUMMARY = Pattern.compile("^\\d+ errors?$");

    private static final int MAX_ISSUES = 5;

    private CompileDiagnostics() {
    }

    /** javac output. Javac prints each error, the wrapped source line, a caret, then extra detail lines. */
    static List<CompileIssue> javac(String log, JavaDriver.SolutionSource source, String code) {
        String[] lines = log.split("\\r?\\n", -1);
        List<String> codeLines = codeLines(code);
        List<CompileIssue> issues = new ArrayList<>();
        for (int i = 0; i < lines.length && issues.size() < MAX_ISSUES; i++) {
            Matcher header = JAVAC_ERROR.matcher(lines[i]);
            if (!header.matches()) {
                continue;
            }
            int wrappedLine = Integer.parseInt(header.group(1));
            int column = 0;
            int next = i + 1;
            if (next + 1 < lines.length && CARET.matcher(lines[next + 1]).matches()) {
                column = source.learnerColumn(wrappedLine, lines[next + 1].indexOf('^') + 1);
                next += 2;
            } else if (next < lines.length && CARET.matcher(lines[next]).matches()) {
                column = source.learnerColumn(wrappedLine, lines[next].indexOf('^') + 1);
                next += 1;
            }
            List<String> details = new ArrayList<>();
            while (next < lines.length && !JAVAC_ERROR.matcher(lines[next]).matches()
                    && !SUMMARY.matcher(lines[next]).matches()) {
                if (!lines[next].isBlank()) {
                    details.add(lines[next].strip());
                }
                next++;
            }
            int line = Math.min(wrappedLine, Math.max(codeLines.size(), 1));
            if (wrappedLine > codeLines.size()) {
                column = 0; // javac points past the last line of the learner's code, at the added closing brace.
            }
            issues.add(new CompileIssue(line, column, header.group(2), details, sourceAt(codeLines, line)));
        }
        return issues;
    }

    /** Syntax errors from the Python compile check. */
    static List<CompileIssue> python(String log, String code) {
        List<String> codeLines = codeLines(code);
        List<CompileIssue> issues = new ArrayList<>();
        for (ResultProtocol.Syntax syntax : ResultProtocol.syntaxErrors(log)) {
            int line = syntax.line();
            int column = syntax.column();
            if (line > codeLines.size()) {
                // End of file errors point one line past the code. Show them on the last line.
                line = Math.max(codeLines.size(), 1);
                column = 0;
            }
            issues.add(new CompileIssue(line, column, syntax.message(), List.of(), sourceAt(codeLines, line)));
        }
        return issues;
    }

    /** The message lines shown in the plain text list: one per issue, with its line. */
    static List<String> messages(List<CompileIssue> issues) {
        List<String> messages = new ArrayList<>();
        for (CompileIssue issue : issues) {
            messages.add(issue.line() > 0 ? "Line " + issue.line() + ": " + issue.message() : issue.message());
        }
        return messages;
    }

    static List<String> codeLines(String code) {
        List<String> lines = new ArrayList<>();
        for (String line : code.split("\n", -1)) {
            lines.add(line.endsWith("\r") ? line.substring(0, line.length() - 1) : line);
        }
        return lines;
    }

    private static String sourceAt(List<String> codeLines, int line) {
        return line >= 1 && line <= codeLines.size() ? codeLines.get(line - 1) : null;
    }
}
