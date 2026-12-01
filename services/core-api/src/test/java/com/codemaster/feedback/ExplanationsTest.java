package com.codemaster.feedback;

import static org.assertj.core.api.Assertions.assertThat;

import com.codemaster.runner.Language;
import org.junit.jupiter.api.Test;

class ExplanationsTest {

    @Test
    void javaCommonErrorsGetAPlainTitleAndFix() {
        assertThat(Explanations.compile(Language.JAVA, "';' expected").title()).isEqualTo("Missing semicolon");
        assertThat(Explanations.compile(Language.JAVA, "cannot find symbol").title()).isEqualTo("Name not found");
        assertThat(Explanations.compile(Language.JAVA, "missing return statement").fix()).contains("return");
        assertThat(Explanations.compile(Language.JAVA, "something unknown").title())
                .isEqualTo("Your code does not compile");
    }

    @Test
    void pythonIndentationAndBracketsGetAdvice() {
        assertThat(Explanations.compile(Language.PYTHON, "unexpected indent").title()).isEqualTo("Unexpected indentation");
        assertThat(Explanations.compile(Language.PYTHON, "'(' was never closed").title()).isEqualTo("Unclosed bracket");
        assertThat(Explanations.compile(Language.PYTHON, "expected ':'").title()).isEqualTo("Missing colon");
    }

    @Test
    void runtimeExceptionsAreExplainedByClassName() {
        assertThat(Explanations.runtime(Language.JAVA, "java.lang.ArithmeticException", "/ by zero").title())
                .isEqualTo("Division by zero");
        assertThat(Explanations.runtime(Language.PYTHON, "KeyError", "'x'").title())
                .isEqualTo("Key missing from dictionary");
        assertThat(Explanations.runtime(Language.PYTHON, "TypeError", "f() takes 1 positional argument").title())
                .isEqualTo("Signature mismatch");
    }

    @Test
    void runLevelNoticesCoverTimeoutMemoryAndOutput() {
        assertThat(Explanations.status("TIMEOUT", 15).title()).isEqualTo("Your code ran out of time");
        assertThat(Explanations.status("MEMORY_LIMIT", 15).title()).isEqualTo("Your code used too much memory");
        assertThat(Explanations.status("OUTPUT_LIMIT", 15).title()).isEqualTo("Your code printed too much output");
        assertThat(Explanations.status("COMPLETED", 15)).isNull();
    }
}
