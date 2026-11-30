package com.codemaster.runner;

/**
 * One input/output pair. Hidden cases are never returned to the learner.
 */
public record TestCase(String input, String expectedOutput, boolean hidden) {}
