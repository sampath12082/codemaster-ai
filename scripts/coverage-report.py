#!/usr/bin/env python3
"""
Coverage audit for Java, Spring Boot, AWS and Distributed systems.

Reads every item under content/ and the concept maps under coverage/, then writes
docs/COVERAGE_REPORT.md: concept, question type, difficulty and version coverage per technology,
with each metric flagged INCOMPLETE below the 95% target. Metric definitions are in the report.

Usage:
    python scripts/coverage-report.py             # write docs/COVERAGE_REPORT.md
    python scripts/coverage-report.py --check     # also exit 1 if any metric is below target
    python scripts/coverage-report.py --out -     # print the report instead of writing it

Exit code 1 means a concept map or a question tag is invalid, or --check found a gap.
Tests: python -m unittest discover -s scripts -p "test_*.py"
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import yaml  # noqa: E402

import coverage_model as cm  # noqa: E402

REPO_ROOT = cm.REPO_ROOT
DEFAULT_OUT = REPO_ROOT / "docs" / "COVERAGE_REPORT.md"
TECHNOLOGIES = (("JAVA", "Java"), ("SPRING_BOOT", "Spring Boot"), ("AWS", "AWS"),
                ("DISTRIBUTED_SYSTEMS", "Distributed systems"))

NOT_MEASURABLE_COMMON = (
    "Level 1 (Beginner) is never reached: EASY is mapped to L2, and the schema has no level field.",
    "Levels L5 to L8 (Senior Engineer, Lead, Architect, Engineering Manager) cannot be recorded: "
    "the schema has three difficulty values.",
    "Level 2 formats other than coding challenge and scenario cannot be recorded: no field stores MCQ, "
    "multi-select, fill in the blank, true/false, output prediction, debugging, code completion, "
    "refactoring, architecture review, design decision, production diagnosis or case study. Quiz types "
    "in progress need a row in ITEM_TYPE_FORMAT before they count.",
    "Level 5 practical dimensions (debugging, optimisation, performance, code review, security, production "
    "support) are not recorded per item.",
    "Level 6 interview company styles and categories are not recorded per item.",
    "Level 8 learner analytics (mastery, accuracy and retention trends) are not implemented, so no learner "
    "data is measured here.",
    "Level 9 quality rules: the validator checks schema, ids, hidden-test leaks and tag validity. It does not "
    "check duplicates in meaning, ambiguity, realism or factual currency.",
    "Level 20 (15-dimension matrix) is not recorded per item.",
    "Tags are declared by the author. The audit checks that a tag exists and that its versions apply. It cannot "
    "check that a question really exercises the concept.",
    "Published items without tags are excluded from every metric. Their count is shown per technology.",
)

NOT_MEASURABLE_BY_TECH = {
    "JAVA": (
        "Versions 8, 11 and 17 are tagged, but the java-driver validator compiles with the local JDK "
        "(21 in this environment). Items are not run on 8, 11 or 17, so those version claims are not verified.",
        "Java graders check outputs only. They do not check code quality, security, performance or concurrency "
        "safety, even for items tagged with concurrency concepts.",
    ),
    "SPRING_BOOT": (
        "The spring-mockmvc graders run against Spring Boot 3.5 only. Items tagged 3.2 are not executed on 3.2, "
        "and no 2.5 or 2.7 item exists yet.",
        "The application cannot grade Spring items yet (docs/HANDOVER.md, section 8), so they are checked only by "
        "the content validator.",
        "Every published Spring item is a coding challenge. No architecture, incident or design-decision item exists.",
    ),
    "AWS": (
        "AWS items are manual-review. No automated run checks the model answer.",
        "Every AWS concept uses CURRENT, so version coverage only shows that a concept has an item. Service limits "
        "and prices change, and the map records no dates or quotas.",
    ),
    "DISTRIBUTED_SYSTEMS": (
        "Distributed systems items are quiz items (MCQ, MULTI_SELECT, TRUE_FALSE, FILL_BLANK, OUTPUT_PREDICTION). "
        "Nothing is executed, and the server checks only the quiz format, so the answer keys are checked by review.",
        "Every distributed-systems concept uses CURRENT, so version coverage only shows that a concept has an item.",
        "Only the Microservices architecture domain has items so far. The Distributed systems fundamentals domain "
        "of coverage/distributed-systems.yml has none yet.",
    ),
}


def load_items(content_dir: Path) -> tuple[list[dict], list[str]]:
    items: list[dict] = []
    errors: list[str] = []
    for path in sorted(content_dir.rglob("*.yml")):
        try:
            data = yaml.safe_load(path.read_text(encoding="utf-8"))
        except yaml.YAMLError as exc:
            errors.append(f"{path.name}: invalid YAML: {exc}")
            continue
        if not isinstance(data, dict):
            errors.append(f"{path.name}: top level must be a mapping")
            continue
        items.append(data)
    return items, errors


def audit(content_dir: Path, coverage_dir: Path) -> tuple[dict[str, cm.Analysis], list[str]]:
    """Runs the whole audit. Returns (analyses by technology, errors). Errors stop the report."""
    maps, errors = cm.load_maps(coverage_dir)
    items, item_errors = load_items(content_dir)
    errors += item_errors
    for item in items:
        for problem in cm.tag_problems(item, maps):
            errors.append(f"{item.get('id')}: {problem}")
    if errors:
        return {}, errors
    analyses = {tech: cm.analyse(maps[tech], items) for tech, _ in TECHNOLOGIES if tech in maps}
    return analyses, []


def _pct(metric: cm.Metric) -> str:
    return f"{metric.percent:.1f}%"


def _status(metric: cm.Metric) -> str:
    return "OK" if metric.complete else "INCOMPLETE"


def _table(header: list[str], rows: list[list[str]]) -> list[str]:
    lines = ["| " + " | ".join(header) + " |", "|" + "|".join("---" for _ in header) + "|"]
    lines += ["| " + " | ".join(row) + " |" for row in rows]
    return lines


def _missing_by_area(analysis: cm.Analysis, ids: set[str]) -> list[str]:
    lines: list[str] = []
    current = None
    for leaf in analysis.leaves:
        if leaf.id not in ids:
            continue
        area = f"{leaf.domain} > {leaf.topic} > {leaf.subtopic}"
        if area != current:
            lines += ["", f"**{area}**", ""]
            current = area
        versions = ", ".join(leaf.versions)
        micro = f" (micro-concept of {leaf.parent})" if leaf.parent else ""
        lines.append(f"- `{leaf.id}` {leaf.name} [{versions}]{micro}")
    return lines


def render_tech(tech: str, label: str, analysis: cm.Analysis, tech_map: cm.TechMap) -> list[str]:
    m = analysis.metrics
    total = len(analysis.leaves)
    untagged = len(analysis.untagged_ids)
    lines = [f"## {label}", ""]
    incomplete = [x for x in m.values() if not x.complete]
    lines.append(f"**Status: {'INCOMPLETE' if incomplete else 'COMPLETE'}.** "
                 f"{len(incomplete)} of {len(m)} metrics are below the {cm.TARGET_PERCENT:.0f}% target.")
    lines.append("")
    lines.append(f"Published items: {analysis.published}. Tagged: {analysis.tagged}. "
                 f"Untagged: {untagged}. Countable concepts: {total}. Versions: {', '.join(tech_map.versions)}.")
    if untagged:
        lines.append("")
        lines.append(f"Untagged items are not counted, so every number below is a lower bound until they are tagged.")
    lines += ["", "### Metrics", ""]
    rows = []
    for key in ("concept", "type", "difficulty", "version", "coding"):
        metric = m[key]
        rows.append([metric.name, f"{metric.achieved} / {metric.possible}", _pct(metric),
                     f"{cm.TARGET_PERCENT:.0f}%", _status(metric)])
    lines += _table(["Metric", "Achieved / possible", "Value", "Target", "Status"], rows)

    lines += ["", "### Question formats (Level 2)", ""]
    fmt_rows = []
    for fmt in cm.L2_FORMATS:
        covered = analysis.leaves_with_format(fmt)
        fmt_rows.append([fmt, str(analysis.format_items.get(fmt, 0)), str(covered), str(total - covered)])
    lines += _table(["Format", "Items", "Concepts with the format", "Concepts without"], fmt_rows)
    if analysis.unmapped_types:
        lines.append("")
        lines.append("Item types with no format mapping (counted in no format): "
                     + ", ".join(f"{t} ({n})" for t, n in sorted(analysis.unmapped_types.items())) + ".")

    lines += ["", "### Difficulty levels (Level 3)", ""]
    level_rows = []
    for level, name in cm.LEVEL_NAMES.items():
        covered = analysis.leaves_with_level(level)
        mapped = [k for k, v in cm.DIFFICULTY_LEVEL.items() if v == level]
        source = f"mapped from {', '.join(mapped)}" if mapped else "not produced by the mapping"
        level_rows.append([f"{level} {name}", source, str(analysis.level_items.get(level, 0)),
                           str(covered), str(total - covered)])
    lines += _table(["Level", "Source", "Items", "Concepts with the level", "Concepts without"], level_rows)

    lines += ["", "### Versions", ""]
    ver_rows = []
    for version, done, applicable in analysis.version_rows:
        pct = 100.0 * done / applicable if applicable else 0.0
        ver_rows.append([version, str(applicable), str(done), f"{pct:.1f}%"])
    lines += _table(["Version", "Applicable concepts", "Covered", "Value"], ver_rows)

    missing_ids = {leaf.id for leaf in analysis.leaves if analysis.leaf_items[leaf.id] == 0}
    lines += ["", f"### Missing concepts ({len(missing_ids)} of {total})", ""]
    if missing_ids:
        lines += _missing_by_area(analysis, missing_ids)
    else:
        lines.append("None.")
    if analysis.untagged_ids:
        lines += ["", "### Untagged published items", ""]
        lines += [f"- `{item_id}`" for item_id in analysis.untagged_ids]

    lines += ["", "### Not measurable yet", ""]
    for note in NOT_MEASURABLE_COMMON + NOT_MEASURABLE_BY_TECH.get(tech, ()):
        lines.append(f"- {note}")
    lines.append("")
    return lines


def render(analyses: dict[str, cm.Analysis], maps: dict[str, cm.TechMap]) -> str:
    lines = [
        "# Coverage report: Java, Spring Boot, AWS and Distributed systems",
        "",
        "Generated by `scripts/coverage-report.py` from `content/` and `coverage/`. "
        "Regenerate it with `python scripts/coverage-report.py`; do not edit it by hand.",
        "",
        f"Target for every metric: {cm.TARGET_PERCENT:.0f}%. Metrics below target are flagged INCOMPLETE.",
        "",
        "## Summary",
        "",
    ]
    rows = []
    for tech, label in TECHNOLOGIES:
        if tech not in analyses:
            continue
        a = analyses[tech]
        m = a.metrics
        rows.append([label, _pct(m["concept"]), _pct(m["type"]), _pct(m["difficulty"]),
                     _pct(m["version"]), _pct(m["coding"]), f"{a.tagged} / {a.published}",
                     "INCOMPLETE" if any(not x.complete for x in m.values()) else "COMPLETE"])
    lines += _table(["Technology", "Concepts", "Question types", "Difficulty", "Versions",
                     "Coding challenges", "Tagged items", "Status"], rows)

    lines += ["", "## Metric definitions", ""]
    defs = [[x.name, x.definition] for x in analyses[next(iter(analyses))].metrics.values()] if analyses else []
    lines += _table(["Metric", "Definition"], defs)
    lines += [
        "",
        "Only PUBLISHED items count. RETIRED and DRAFT items are ignored. An item counts toward a concept only "
        "when its `concepts` tags are valid. A concept is a leaf of the map; parent nodes are not counted.",
        "",
        "## Mappings used",
        "",
        "Existing difficulty values map to the Level 3 model as follows. This is an assumption, stated in "
        "`scripts/coverage_model.py`.",
        "",
    ]
    lines += _table(["Item difficulty", "Level"], [[k, f"{v} {cm.LEVEL_NAMES[v]}"]
                                                     for k, v in cm.DIFFICULTY_LEVEL.items()])
    lines += ["", "Existing item types map to Level 2 formats as follows. Other types count in no format.", ""]
    lines += _table(["Item type", "Level 2 format"], [[k, v] for k, v in cm.ITEM_TYPE_FORMAT.items()])
    lines.append("")

    for tech, label in TECHNOLOGIES:
        if tech in analyses:
            lines += render_tech(tech, label, analyses[tech], maps[tech])
    return "\n".join(lines).rstrip() + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--content", type=Path, default=cm.CONTENT_DIR, help="content directory")
    parser.add_argument("--coverage", type=Path, default=cm.COVERAGE_DIR, help="concept map directory")
    parser.add_argument("--out", default=str(DEFAULT_OUT), help="output file, or - for stdout")
    parser.add_argument("--check", action="store_true", help="exit 1 if any metric is below target")
    args = parser.parse_args(argv)

    analyses, errors = audit(args.content, args.coverage)
    if errors:
        for error in errors:
            print(f"FAIL  {error}")
        print(f"\n{len(errors)} problem(s); no report written.")
        return 1

    maps, _ = cm.load_maps(args.coverage)
    report = render(analyses, maps)
    if args.out == "-":
        sys.stdout.write(report)
    else:
        out = Path(args.out)
        out.parent.mkdir(parents=True, exist_ok=True)
        with open(out, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(report)
        print(f"wrote {out}")

    for tech, label in TECHNOLOGIES:
        if tech in analyses:
            a = analyses[tech]
            parts = ", ".join(f"{k} {_pct(v)}" for k, v in a.metrics.items())
            print(f"{label}: {parts}")

    gaps = [label for tech, label in TECHNOLOGIES
            if tech in analyses and any(not x.complete for x in analyses[tech].metrics.values())]
    if gaps:
        print("INCOMPLETE: " + ", ".join(gaps))
    return 1 if args.check and gaps else 0


if __name__ == "__main__":
    sys.exit(main())
