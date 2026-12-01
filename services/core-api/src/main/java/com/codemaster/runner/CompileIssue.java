package com.codemaster.runner;

import java.util.List;

/**
 * One compiler error, located in the learner's own code. Line and column count from 1; a column of 0 means
 * the compiler gave no position. Java imports and the class wrapper are added by the runner and removed
 * before this is built, so the numbers match what the learner typed.
 *
 * @param line       line in the learner's code
 * @param column     column in the learner's code, 1-based, or 0 when unknown
 * @param message    the compiler's message, for example {@code ';' expected}
 * @param details    extra compiler lines such as {@code symbol: variable total}
 * @param sourceLine the learner's line {@code line}, without its line break; null when out of range
 */
public record CompileIssue(int line, int column, String message, List<String> details, String sourceLine) {

    public CompileIssue {
        details = details == null ? List.of() : List.copyOf(details);
    }
}
