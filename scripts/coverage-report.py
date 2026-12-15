#!/usr/bin/env python3
"""
Coverage audit for Java, Spring Boot, AWS, Distributed systems, Solution architecture, SQL Server, Python and Engineering management.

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
                ("DISTRIBUTED_SYSTEMS", "Distributed systems"), ("SOLUTION_ARCHITECTURE", "Solution architecture"),
                ("SQL_SERVER", "SQL Server"), ("PYTHON", "Python"),
                ("ENGINEERING_MANAGEMENT", "Engineering management"))

NOT_MEASURABLE_COMMON = (
    "Levels L1 and L5 to L8 are recorded only when an item declares `level` explicitly. Items without it map "
    "EASY to L2, MEDIUM to L3 and HARD to L4, so older items never reach L1 or L5 to L8.",
    "The server still has three difficulty values. A declared level must agree with its difficulty "
    "(L1, L2 EASY; L3 MEDIUM; L4 to L8 HARD), so the app shows EASY, MEDIUM or HARD, not the finer level.",
    "Formats other than the quiz types, coding and scenario are written-answer or java-driver items whose "
    "`type` names the format. The `type` is a label: nothing checks that the item really is a debugging or "
    "refactoring exercise except review.",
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
    "SOLUTION_ARCHITECTURE": (
        "Solution architecture items are quiz and written-answer items. Nothing is executed, so the answer keys are checked by review.",
        "Every solution-architecture concept uses CURRENT, so version coverage only shows that a concept has an item.",
    ),
    "SQL_SERVER": (
        "The sql-server-docker grader runs SQL Server 2022 only, so 2019 claims are not verified by execution.",
        "Graded items compare one result set from one data set in one session. They cannot show blocking or "
        "deadlocks, cannot use server-level permissions, and do not check performance or plans.",
        "Quiz and written-answer items are not executed, so their answer keys are checked by review.",
    ),
    "ENGINEERING_MANAGEMENT": (
        "Process, people and contract answers are judged by review against a model answer, not executed.",
        "Computation items (velocity, capacity, burndown, billing) run in the python-unittest grader and compare return values only.",
        "Quiz and written-answer items are not executed, so their answer keys are checked by review.",
    ),
    "PYTHON": (
        "The python-unittest grader runs Python 3.12 with the standard library only, and the content checks also run "
        "on 3.12 only. Claims for 3.9, 3.10 and 3.11 are not verified by execution.",
        "Graded items compare return values. They do not check code quality, performance, security or thread safety.",
        "Quiz and written-answer items are not executed, so their answer keys are checked by review.",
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

    lines += ["", "### Coverage by domain", "",
              "The same three headline metrics, computed over the leaves of each domain, so a finished area is "
              "not hidden by an unfinished one.", ""]
    dom_rows = []
    for domain in dict.fromkeys(leaf.domain for leaf in analysis.leaves):
        dl = [leaf for leaf in analysis.leaves if leaf.domain == domain]
        n = len(dl)
        c = sum(1 for leaf in dl if analysis.leaf_items[leaf.id] > 0)
        t = sum(len(analysis.leaf_formats[leaf.id]) for leaf in dl)
        d = sum(len(analysis.leaf_levels[leaf.id]) for leaf in dl)
        pc, pt, pd = 100.0 * c / n, 100.0 * t / (n * len(cm.L2_FORMATS)), 100.0 * d / (n * len(cm.LEVEL_NAMES))
        ok = min(pc, pt, pd) >= cm.TARGET_PERCENT
        dom_rows.append([domain, str(n), f"{pc:.1f}%", f"{pt:.1f}%", f"{pd:.1f}%", "OK" if ok else "INCOMPLETE"])
    lines += _table(["Domain", "Concepts", "Concept coverage", "Question types", "Difficulty", "Status"], dom_rows)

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


def focus_rows(analyses: dict[str, cm.Analysis], focus_path: Path) -> tuple[list[list[str]], list[str]]:
    """One row per focus area in coverage/focus.yml. Returns (rows, errors); unknown leaf ids are errors."""
    if not focus_path.exists():
        return [], []
    data = yaml.safe_load(focus_path.read_text(encoding="utf-8")) or {}
    by_id = {leaf.id: (a, leaf) for a in analyses.values() for leaf in a.leaves}
    rows, errors = [], []
    for area in data.get("areas", []):
        ids = area.get("leaves", [])
        unknown = [i for i in ids if i not in by_id]
        if unknown:
            errors.append(f"focus.yml: area {area.get('name')!r} lists unknown leaves {unknown}")
            continue
        n = len(ids)
        covered = sum(1 for i in ids if by_id[i][0].leaf_items[i] > 0)
        pairs = sum(len(by_id[i][0].leaf_formats[i]) for i in ids)
        levels = sum(len(by_id[i][0].leaf_levels[i]) for i in ids)
        pc, pt, pl = 100.0 * covered / n, 100.0 * pairs / (n * len(cm.L2_FORMATS)), 100.0 * levels / (n * len(cm.LEVEL_NAMES))
        items = sum(by_id[i][0].leaf_items[i] for i in ids)
        ok = min(pc, pt, pl) >= cm.TARGET_PERCENT
        rows.append([area["name"], str(n), str(items), f"{pc:.1f}%", f"{pt:.1f}%", f"{pl:.1f}%", "OK" if ok else "INCOMPLETE"])
    return rows, errors


def render(analyses: dict[str, cm.Analysis], maps: dict[str, cm.TechMap], focus_path: Path | None = None) -> str:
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

    frows, _ = focus_rows(analyses, focus_path or (cm.COVERAGE_DIR / "focus.yml"))
    if frows:
        lines += ["", "## Focus areas (target 95% on all three)", "",
                  "Defined in `coverage/focus.yml`. Item counts are tag counts, so one item that tags two leaves counts twice.", ""]
        lines += _table(["Area", "Leaves", "Tags", "Concepts", "Question types", "Difficulty", "Status"], frows)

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
    focus_path = args.coverage / "focus.yml"
    _, focus_errors = focus_rows(analyses, focus_path)
    if focus_errors:
        for error in focus_errors:
            print(f"FAIL  {error}")
        return 1
    report = render(analyses, maps, focus_path)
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
