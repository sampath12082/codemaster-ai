package com.codemaster.runner;

/**
 * What happened to one test. Visible tests carry their input, expected and actual values and any exception
 * with the learner's line. Hidden tests carry only an outcome: the constructor rejects any detail on them,
 * so no hidden value can reach a response by mistake.
 *
 * @param number       position among tests of the same kind, counting from 1 ("sample 2", "hidden 3")
 * @param hidden       true for hidden tests
 * @param outcome      server-chosen category
 * @param input        visible tests: the test's input expression
 * @param expected     visible tests: the expected value as written in the content
 * @param actual       visible tests: the learner's value, shortened; null when none was produced
 * @param errorType    visible tests: the exception's class name, when the test threw
 * @param errorMessage visible tests: the exception's message, shortened
 * @param line         visible tests: the learner's line where the exception was raised; 0 when unknown
 */
public record TestReport(int number, boolean hidden, Outcome outcome, String input, String expected, String actual,
                         String errorType, String errorMessage, int line) {

    public enum Outcome {
        PASSED("passed"),
        WRONG_ANSWER("wrong answer"),
        THREW_ERROR("threw an error"),
        TIMED_OUT("timed out"),
        DID_NOT_FINISH("did not finish");

        private final String label;

        Outcome(String label) {
            this.label = label;
        }

        public String label() {
            return label;
        }
    }

    public TestReport {
        if (outcome == null) {
            throw new IllegalArgumentException("outcome is required");
        }
        if (hidden && (input != null || expected != null || actual != null || errorType != null
                || errorMessage != null || line != 0)) {
            throw new IllegalArgumentException("hidden tests may only report an outcome");
        }
    }

    public static TestReport hidden(int number, Outcome outcome) {
        return new TestReport(number, true, outcome, null, null, null, null, null, 0);
    }

    public static TestReport visible(int number, Outcome outcome, String input, String expected, String actual,
                                     String errorType, String errorMessage, int line) {
        return new TestReport(number, false, outcome, input, expected, actual, errorType, errorMessage, line);
    }
}
