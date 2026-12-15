"""Tests for the coverage model and the coverage report. Run: python -m unittest discover -s scripts -p "test_*.py"."""

from __future__ import annotations

import importlib.util
import io
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

import yaml

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))

import coverage_model as cm  # noqa: E402


def _load(name: str, filename: str):
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / filename)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


report = _load("coverage_report", "coverage-report.py")
validator = _load("validate_content", "validate-content.py")

JV = ["8", "11", "17", "21"]


def java_map(concepts: list[dict] | None = None, technology: str = "JAVA") -> dict:
    """A small valid map: one domain, one topic, one subtopic."""
    if concepts is None:
        concepts = [
            {"id": "JAVA.alpha", "name": "Alpha", "versions": JV},
            {"id": "JAVA.beta", "name": "Beta", "versions": ["17", "21"]},
        ]
    return {
        "technology": technology,
        "versions": JV,
        "domains": [{"name": "D", "topics": [{"name": "T", "subtopics": [{"name": "S", "concepts": concepts}]}]}],
    }


def minimal_map(tech: str) -> dict:
    """A valid one-concept map for a technology other than the one a test is about."""
    versions = list(cm.ALLOWED_VERSIONS[tech])
    return {"technology": tech, "versions": versions, "domains": [{"name": "D", "topics": [
        {"name": "T", "subtopics": [{"name": "S", "concepts": [
            {"id": f"{tech}.placeholder", "name": "Placeholder", "versions": versions}]}]}]}]}


def item(item_id: str, *, status: str = "PUBLISHED", kind: str = "CODING", difficulty: str = "EASY",
          versions=None, concepts=None, technology: str = "JAVA") -> dict:
    data = {"id": item_id, "technology": technology, "status": status, "type": kind,
            "difficulty": difficulty, "versions": versions or JV}
    if concepts is not None:
        data["concepts"] = concepts
    return data


class MapParsingTests(unittest.TestCase):
    def test_repository_maps_load_without_errors(self):
        maps, errors = cm.load_maps()
        self.assertEqual(errors, [])
        self.assertEqual(set(maps), {"JAVA", "SPRING_BOOT", "AWS", "DISTRIBUTED_SYSTEMS", "SOLUTION_ARCHITECTURE", "SQL_SERVER", "PYTHON", "ENGINEERING_MANAGEMENT"})
        for tech_map in maps.values():
            self.assertTrue(tech_map.leaves)

    def test_parent_concepts_are_not_leaves_and_micro_concepts_are(self):
        data = java_map([{"id": "JAVA.parent", "name": "Parent", "versions": JV, "micro": [
            {"id": "JAVA.child-one", "name": "One"},
            {"id": "JAVA.child-two", "name": "Two", "versions": ["21"]}]}])
        tech_map, errors = cm.parse_map(data, "test")
        self.assertEqual(errors, [])
        self.assertNotIn("JAVA.parent", tech_map.leaves)
        self.assertEqual(tech_map.parents["JAVA.parent"], ["JAVA.child-one", "JAVA.child-two"])
        self.assertEqual(tech_map.leaves["JAVA.child-one"].versions, tuple(JV))
        self.assertEqual(tech_map.leaves["JAVA.child-two"].versions, ("21",))
        self.assertEqual(tech_map.leaves["JAVA.child-two"].parent, "JAVA.parent")

    def test_micro_concept_cannot_list_versions_outside_its_parent(self):
        data = java_map([{"id": "JAVA.parent", "name": "Parent", "versions": ["17", "21"], "micro": [
            {"id": "JAVA.child", "name": "Child", "versions": ["8"]}]}])
        _, errors = cm.parse_map(data, "test")
        self.assertTrue(any("outside its parent" in e for e in errors), errors)

    def test_duplicate_ids_are_reported(self):
        data = java_map([{"id": "JAVA.dup", "name": "A", "versions": JV},
                         {"id": "JAVA.dup", "name": "B", "versions": JV}])
        _, errors = cm.parse_map(data, "test")
        self.assertTrue(any("duplicate id JAVA.dup" in e for e in errors), errors)

    def test_id_must_carry_the_technology_prefix(self):
        data = java_map([{"id": "AWS.alpha", "name": "Alpha", "versions": JV}])
        _, errors = cm.parse_map(data, "test")
        self.assertTrue(any("must start with JAVA." in e for e in errors), errors)

    def test_versions_must_be_allowed_for_the_technology(self):
        data = java_map()
        data["versions"] = ["9"]
        tech_map, errors = cm.parse_map(data, "test")
        self.assertIsNone(tech_map)
        self.assertTrue(any("not allowed" in e for e in errors), errors)

    def test_unknown_concept_key_is_reported(self):
        data = java_map([{"id": "JAVA.alpha", "name": "Alpha", "versions": JV, "versionz": JV}])
        _, errors = cm.parse_map(data, "test")
        self.assertTrue(any("unknown keys" in e for e in errors), errors)

    def test_empty_subtopic_is_reported(self):
        data = java_map([])
        _, errors = cm.parse_map(data, "test")
        self.assertTrue(any("has no concepts" in e for e in errors), errors)

    def test_missing_map_file_is_an_error(self):
        with tempfile.TemporaryDirectory() as tmp:
            _, errors = cm.load_maps(Path(tmp))
        self.assertEqual(len(errors), len(cm.MAP_FILES))


class TagTests(unittest.TestCase):
    def setUp(self):
        data = java_map([
            {"id": "JAVA.alpha", "name": "Alpha", "versions": JV},
            {"id": "JAVA.beta", "name": "Beta", "versions": ["17", "21"]},
            {"id": "JAVA.parent", "name": "Parent", "versions": JV, "micro": [
                {"id": "JAVA.child", "name": "Child"}]},
        ])
        self.maps = {"JAVA": cm.parse_map(data, "test")[0]}

    def test_absent_field_is_allowed(self):
        self.assertEqual(cm.tag_problems(item("j-1"), self.maps), [])

    def test_valid_tags_pass(self):
        self.assertEqual(cm.tag_problems(item("j-1", concepts=["JAVA.alpha", "JAVA.child"]), self.maps), [])

    def test_unknown_id_fails(self):
        problems = cm.tag_problems(item("j-1", concepts=["JAVA.missing"]), self.maps)
        self.assertTrue(any("not in the JAVA map" in p for p in problems), problems)

    def test_parent_id_fails_and_names_its_children(self):
        problems = cm.tag_problems(item("j-1", concepts=["JAVA.parent"]), self.maps)
        self.assertTrue(any("is a parent" in p and "JAVA.child" in p for p in problems), problems)

    def test_version_not_applicable_to_concept_fails(self):
        problems = cm.tag_problems(item("j-1", versions=["8", "21"], concepts=["JAVA.beta"]), self.maps)
        self.assertTrue(any("does not apply to versions ['8']" in p for p in problems), problems)

    def test_duplicate_tag_fails(self):
        problems = cm.tag_problems(item("j-1", concepts=["JAVA.alpha", "JAVA.alpha"]), self.maps)
        self.assertTrue(any("listed twice" in p for p in problems), problems)

    def test_empty_list_fails(self):
        self.assertTrue(cm.tag_problems(item("j-1", concepts=[]), self.maps))

    def test_technology_without_map_fails(self):
        problems = cm.tag_problems(item("p-1", concepts=["JAVA.alpha"], technology="PYTHON"), self.maps)
        self.assertTrue(any("no concept map" in p for p in problems), problems)

    def test_non_string_tag_fails(self):
        self.assertTrue(cm.tag_problems(item("j-1", concepts=[3]), self.maps))


class AnalysisTests(unittest.TestCase):
    def setUp(self):
        data = java_map([
            {"id": "JAVA.alpha", "name": "Alpha", "versions": JV},
            {"id": "JAVA.beta", "name": "Beta", "versions": ["17", "21"]},
        ])
        self.tech_map = cm.parse_map(data, "test")[0]

    def test_only_published_items_count(self):
        items = [item("a", concepts=["JAVA.alpha"]),
                 item("b", status="DRAFT", concepts=["JAVA.beta"]),
                 item("c", status="RETIRED", concepts=["JAVA.beta"])]
        result = cm.analyse(self.tech_map, items)
        self.assertEqual(result.published, 1)
        self.assertEqual(result.metrics["concept"].achieved, 1)

    def test_other_technologies_are_ignored(self):
        items = [item("a", concepts=["JAVA.alpha"]), item("aws", technology="AWS")]
        self.assertEqual(cm.analyse(self.tech_map, items).published, 1)

    def test_untagged_items_are_listed_and_excluded_from_metrics(self):
        items = [item("a"), item("b", concepts=["JAVA.alpha"])]
        result = cm.analyse(self.tech_map, items)
        self.assertEqual(result.untagged_ids, ["a"])
        self.assertEqual(result.tagged, 1)
        self.assertEqual(result.metrics["concept"].achieved, 1)

    def test_concept_coverage_counts_leaves_not_items(self):
        items = [item("a", concepts=["JAVA.alpha"]), item("b", concepts=["JAVA.alpha"])]
        metric = cm.analyse(self.tech_map, items).metrics["concept"]
        self.assertEqual((metric.achieved, metric.possible), (1, 2))

    def test_question_type_counts_distinct_formats_per_leaf(self):
        items = [item("a", kind="CODING", concepts=["JAVA.alpha"]),
                 item("b", kind="SCENARIO", concepts=["JAVA.alpha"])]
        metric = cm.analyse(self.tech_map, items).metrics["type"]
        self.assertEqual((metric.achieved, metric.possible), (2, 2 * len(cm.L2_FORMATS)))

    def test_unmapped_item_type_contributes_no_format(self):
        result = cm.analyse(self.tech_map, [item("a", kind="UNKNOWN_KIND", concepts=["JAVA.alpha"])])
        self.assertEqual(result.metrics["type"].achieved, 0)
        self.assertEqual(result.unmapped_types["UNKNOWN_KIND"], 1)
        self.assertEqual(result.metrics["concept"].achieved, 1)

    def test_difficulty_uses_the_documented_mapping(self):
        items = [item("a", difficulty="EASY", concepts=["JAVA.alpha"]),
                 item("b", difficulty="HARD", concepts=["JAVA.alpha"])]
        result = cm.analyse(self.tech_map, items)
        self.assertEqual(result.leaf_levels["JAVA.alpha"], {"L2", "L4"})
        self.assertEqual(result.metrics["difficulty"].achieved, 2)
        self.assertEqual(result.metrics["difficulty"].possible, 2 * len(cm.LEVEL_NAMES))

    def test_version_coverage_counts_each_applicable_version_once(self):
        result = cm.analyse(self.tech_map, [item("a", versions=["17"], concepts=["JAVA.beta"])])
        self.assertEqual(result.leaf_versions["JAVA.beta"], {"17"})
        metric = result.metrics["version"]
        # JAVA.alpha has 4 versions and JAVA.beta has 2, so 6 applicable pairs in total.
        self.assertEqual((metric.achieved, metric.possible), (1, 6))

    def test_item_claiming_an_inapplicable_version_is_not_counted(self):
        # The tag is invalid (8 does not apply to JAVA.beta), so the audit reports it and analyse skips it.
        result = cm.analyse(self.tech_map, [item("a", versions=["8", "17"], concepts=["JAVA.beta"])])
        self.assertEqual(result.tagged, 0)
        self.assertEqual(result.metrics["concept"].achieved, 0)

    def test_coding_metric_counts_leaves_with_a_coding_challenge(self):
        items = [item("a", kind="CODING", concepts=["JAVA.alpha"]),
                 item("b", kind="SCENARIO", concepts=["JAVA.beta"])]
        self.assertEqual(cm.analyse(self.tech_map, items).metrics["coding"].achieved, 1)

    def test_version_rows_cover_every_map_version(self):
        rows = cm.analyse(self.tech_map, []).version_rows
        self.assertEqual([r[0] for r in rows], JV)
        self.assertEqual(rows[-1], ("21", 0, 2))


class MetricTests(unittest.TestCase):
    def test_target_is_inclusive_at_95(self):
        self.assertTrue(cm.Metric("x", 95, 100, "").complete)
        self.assertFalse(cm.Metric("x", 94, 100, "").complete)

    def test_zero_possible_is_zero_percent_not_an_error(self):
        self.assertEqual(cm.Metric("x", 0, 0, "").percent, 0.0)


class ConsistencyTests(unittest.TestCase):
    def test_model_versions_match_the_validator(self):
        for tech, versions in cm.ALLOWED_VERSIONS.items():
            self.assertEqual(set(versions), validator.ALLOWED_VERSIONS[tech], tech)

    def test_every_in_scope_item_type_has_a_format_mapping(self):
        types = set()
        for path in (cm.CONTENT_DIR).rglob("*.yml"):
            data = yaml.safe_load(path.read_text(encoding="utf-8"))
            if data.get("technology") in {"JAVA", "SPRING_BOOT", "AWS", "DISTRIBUTED_SYSTEMS", "SOLUTION_ARCHITECTURE"} and data.get("status") == "PUBLISHED":
                types.add(data["type"])
        self.assertTrue(types <= set(cm.ITEM_TYPE_FORMAT), types - set(cm.ITEM_TYPE_FORMAT))

    def test_every_difficulty_maps_to_a_known_level(self):
        self.assertEqual(set(cm.DIFFICULTY_LEVEL.values()) - set(cm.LEVEL_NAMES), set())

    def test_every_repository_tag_is_valid(self):
        maps, errors = cm.load_maps()
        self.assertEqual(errors, [])
        problems = []
        for path in cm.CONTENT_DIR.rglob("*.yml"):
            data = yaml.safe_load(path.read_text(encoding="utf-8"))
            problems += cm.tag_problems(data, maps)
        self.assertEqual(problems, [])


class ReportTests(unittest.TestCase):
    def _write_tree(self, root: Path, concepts: list[dict], items: list[dict]) -> tuple[Path, Path]:
        coverage = root / "coverage"
        content = root / "content"
        coverage.mkdir()
        content.mkdir()
        for tech, filename in cm.MAP_FILES.items():
            data = java_map(concepts) if tech == "JAVA" else minimal_map(tech)
            (coverage / filename).write_text(yaml.safe_dump(data), encoding="utf-8")
        for index, data in enumerate(items):
            (content / f"item-{index}.yml").write_text(yaml.safe_dump(data), encoding="utf-8")
        return content, coverage

    def test_report_flags_incomplete_and_lists_missing_concepts(self):
        with tempfile.TemporaryDirectory() as tmp:
            content, coverage = self._write_tree(
                Path(tmp),
                [{"id": "JAVA.alpha", "name": "Alpha", "versions": JV},
                 {"id": "JAVA.beta", "name": "Beta", "versions": JV}],
                [item("a", concepts=["JAVA.alpha"])])
            out = io.StringIO()
            with redirect_stdout(out):
                code = report.main(["--content", str(content), "--coverage", str(coverage), "--out", "-"])
        self.assertEqual(code, 0)
        text = out.getvalue() if out.getvalue() else ""
        self.assertIn("**Status: INCOMPLETE.**", text)
        self.assertIn("`JAVA.beta`", text)
        self.assertIn("| Concept coverage | 1 / 2 | 50.0% |", text)

    def test_check_mode_fails_when_below_target(self):
        with tempfile.TemporaryDirectory() as tmp:
            content, coverage = self._write_tree(
                Path(tmp), [{"id": "JAVA.alpha", "name": "Alpha", "versions": JV}], [item("a", concepts=["JAVA.alpha"])])
            with redirect_stdout(io.StringIO()):
                code = report.main(["--content", str(content), "--coverage", str(coverage), "--out", "-", "--check"])
        self.assertEqual(code, 1)

    def test_invalid_tag_stops_the_report_and_writes_nothing(self):
        with tempfile.TemporaryDirectory() as tmp:
            content, coverage = self._write_tree(
                Path(tmp), [{"id": "JAVA.alpha", "name": "Alpha", "versions": JV}],
                [item("a", concepts=["JAVA.nope"])])
            target = Path(tmp) / "report.md"
            with redirect_stdout(io.StringIO()):
                code = report.main(["--content", str(content), "--coverage", str(coverage), "--out", str(target)])
            self.assertEqual(code, 1)
            self.assertFalse(target.exists())

    def test_report_is_deterministic(self):
        with tempfile.TemporaryDirectory() as tmp:
            content, coverage = self._write_tree(
                Path(tmp), [{"id": "JAVA.alpha", "name": "Alpha", "versions": JV}], [item("a", concepts=["JAVA.alpha"])])
            first = io.StringIO()
            second = io.StringIO()
            with redirect_stdout(first):
                report.main(["--content", str(content), "--coverage", str(coverage), "--out", "-"])
            with redirect_stdout(second):
                report.main(["--content", str(content), "--coverage", str(coverage), "--out", "-"])
        self.assertEqual(first.getvalue().split("wrote")[0], second.getvalue().split("wrote")[0])

    def test_committed_report_matches_the_generator(self):
        committed = cm.REPO_ROOT / "docs" / "COVERAGE_REPORT.md"
        if not committed.exists():
            self.skipTest("docs/COVERAGE_REPORT.md not generated yet")
        analyses, errors = report.audit(cm.CONTENT_DIR, cm.COVERAGE_DIR)
        self.assertEqual(errors, [])
        maps, _ = cm.load_maps()
        expected = report.render(analyses, maps)
        self.assertEqual(committed.read_text(encoding="utf-8"), expected,
                         "docs/COVERAGE_REPORT.md is stale; run python scripts/coverage-report.py")


if __name__ == "__main__":
    unittest.main()
