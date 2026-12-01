"""Tests for the assessment block checks in validate-content.py. Run: python -m unittest discover -s scripts -p "test_*.py"."""

from __future__ import annotations

import importlib.util
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
_spec = importlib.util.spec_from_file_location("validate_content", HERE / "validate-content.py")
validate = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(validate)


def block(**overrides):
    value = {
        "probes": "Per-key state.",
        "concepts": ["maps"],
        "time_complexity": "O(n)",
        "space_complexity": "O(n)",
        "edge_cases": ["A key that never repeats."],
        "follow_ups": ["What if keys are sparse?"],
    }
    value.update(overrides)
    return value


def item(assessment, **extra):
    base = {
        "id": "java-test",
        "grader": "java-driver",
        "statement": "Statement.",
        "reference_solution": "public int f() { return 1; }",
        "tests": [{"args": "7", "expected": "8", "hidden": True}],
        "examples": [],
    }
    base.update(extra)
    if assessment is not None:
        base["assessment"] = assessment
    return base


class AssessmentErrors(unittest.TestCase):
    def test_a_complete_block_has_no_errors(self):
        self.assertEqual(validate.assessment_errors(item(block())), [])

    def test_no_block_is_fine(self):
        self.assertEqual(validate.assessment_errors(item(None)), [])

    def test_unknown_key_is_reported(self):
        errors = validate.assessment_errors(item(block(solution="x")))
        self.assertTrue(any("unknown key 'solution'" in e for e in errors))

    def test_complexity_needs_big_o(self):
        errors = validate.assessment_errors(item(block(time_complexity="linear")))
        self.assertTrue(any("Big-O" in e for e in errors))

    def test_lists_are_bounded(self):
        errors = validate.assessment_errors(item(block(follow_ups=[])))
        self.assertTrue(any("follow_ups" in e for e in errors))

    def test_blank_probes_is_reported(self):
        errors = validate.assessment_errors(item(block(probes="  ")))
        self.assertTrue(any("probes" in e for e in errors))


class AssessmentLeaks(unittest.TestCase):
    def test_a_hidden_argument_quoted_in_prose_is_a_leak(self):
        notes = block(edge_cases=["An input of 7 is special."])
        self.assertTrue(validate.assessment_leak_errors(item(notes)))

    def test_a_long_hidden_expected_value_is_a_leak_anywhere(self):
        tests = [{"args": "x", "expected": "eight-hundred", "hidden": True}]
        clean = item(block(probes="A general note."), tests=tests)
        leaky = item(block(follow_ups=["Explain why eight-hundred is returned."]), tests=tests)
        self.assertEqual(validate.assessment_leak_errors(clean), [])
        self.assertTrue(validate.assessment_leak_errors(leaky))

    def test_complexity_fields_may_name_n_and_one(self):
        notes = block(time_complexity="O(1)")
        self.assertEqual(validate.assessment_leak_errors(item(notes, tests=[
            {"args": "1", "expected": "2", "hidden": True}])), [])

    def test_a_copied_reference_line_is_a_leak(self):
        line = "public int f() { return helper(alpha, beta); }"
        notes = block(edge_cases=["The method is " + line])
        self.assertTrue(validate.assessment_leak_errors(item(notes, reference_solution=line)))

    def test_quiz_answers_are_protected(self):
        quiz_item = {
            "id": "quiz-test",
            "grader": "quiz",
            "quiz": {"options": ["alpha option", "beta option"], "answer": 1, "explanation": "x"},
            "assessment": block(probes="The beta option is right."),
        }
        self.assertTrue(validate.assessment_leak_errors(quiz_item))


if __name__ == "__main__":
    unittest.main()
