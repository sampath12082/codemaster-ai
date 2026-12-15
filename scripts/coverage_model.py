#!/usr/bin/env python3
"""
Concept maps and question concept tags, shared by validate-content.py and coverage-report.py.

Maps live in coverage/<tech>.yml. Each map is a tree:
    domain > topic > subtopic > concept > micro-concept (micro-concepts are optional)

Only leaves are countable. A concept that has micro-concepts is a parent and is not countable;
its micro-concepts are. A question declares what it exercises with an optional field:

    concepts: [JAVA.hashmap, JAVA.collection-performance]

A tag is valid when the id is a leaf of the question's technology and every version the question
lists is applicable to that leaf. Questions without the field are untagged: they are allowed,
and the coverage report counts them separately.
"""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

import yaml

REPO_ROOT = Path(__file__).resolve().parent.parent
COVERAGE_DIR = REPO_ROOT / "coverage"
CONTENT_DIR = REPO_ROOT / "content"

# Technologies with a concept map. The map file name is fixed per technology.
MAP_FILES = {"JAVA": "java.yml", "SPRING_BOOT": "spring-boot.yml", "AWS": "aws.yml",
             "DISTRIBUTED_SYSTEMS": "distributed-systems.yml", "SOLUTION_ARCHITECTURE": "solution-architecture.yml",
             "SQL_SERVER": "sql-server.yml", "PYTHON": "python.yml",
             "ENGINEERING_MANAGEMENT": "engineering-management.yml"}

# Versions a concept may list. Must equal ALLOWED_VERSIONS in scripts/validate-content.py
# for these technologies; a unit test checks that they agree.
ALLOWED_VERSIONS = {
    "JAVA": ("8", "11", "17", "21"),
    "SPRING_BOOT": ("2.5", "2.7", "3.0", "3.2", "3.5"),
    "AWS": ("CURRENT",),
    "DISTRIBUTED_SYSTEMS": ("CURRENT",),
    "SOLUTION_ARCHITECTURE": ("CURRENT",),
    "SQL_SERVER": ("2016", "2019", "2022"),
    "PYTHON": ("3.8", "3.9", "3.10", "3.11", "3.12"),
    "ENGINEERING_MANAGEMENT": ("CURRENT",),
}

ID_PATTERN = re.compile(r"^[A-Z_]+\.[a-z0-9]+(?:-[a-z0-9]+)*$")

# The 14 question formats from docs/COVERAGE_REQUIREMENTS.md, Level 2, in the owner's order.
L2_FORMATS = (
    "MCQ",
    "MULTI_SELECT",
    "FILL_BLANK",
    "TRUE_FALSE",
    "OUTPUT_PREDICTION",
    "DEBUGGING",
    "CODE_COMPLETION",
    "CODING_CHALLENGE",
    "REFACTORING",
    "SCENARIO_INTERVIEW",
    "ARCHITECTURE_REVIEW",
    "DESIGN_DECISION",
    "PRODUCTION_DIAGNOSIS",
    "CASE_STUDY",
)

# Existing item `type` values mapped to a Level 2 format. Anything not listed is "unmapped":
# it is counted in the report and contributes to no format. Add a row when a new question type
# lands (for example MCQ from the quiz work) so its items count.
ITEM_TYPE_FORMAT = {
    "MCQ": "MCQ",
    "MULTI_SELECT": "MULTI_SELECT",
    "FILL_BLANK": "FILL_BLANK",
    "TRUE_FALSE": "TRUE_FALSE",
    "OUTPUT_PREDICTION": "OUTPUT_PREDICTION",
    "CODING": "CODING_CHALLENGE",
    "SPRING_CHALLENGE": "CODING_CHALLENGE",
    "SQL_EXERCISE": "CODING_CHALLENGE",
    "SCENARIO": "SCENARIO_INTERVIEW",
    # Formats added for the OOP, design, system design and CI/CD work. Quiz formats are auto-graded; the
    # code formats use java-driver; the rest are written answers (grader: manual-review).
    "SCENARIO_INTERVIEW": "SCENARIO_INTERVIEW",
    "CODE_COMPLETION": "CODE_COMPLETION",
    "DEBUGGING": "DEBUGGING",
    "REFACTORING": "REFACTORING",
    "CODING_CHALLENGE": "CODING_CHALLENGE",
    "ARCHITECTURE_REVIEW": "ARCHITECTURE_REVIEW",
    "DESIGN_DECISION": "DESIGN_DECISION",
    "PRODUCTION_DIAGNOSIS": "PRODUCTION_DIAGNOSIS",
    "CASE_STUDY": "CASE_STUDY",
}

# Existing difficulty values mapped to the Level 3 model. The mapping is an assumption:
# EASY is treated as L2 (Basic) because the platform targets engineers, so L1 is never reached.
DIFFICULTY_LEVEL = {"EASY": "L2", "MEDIUM": "L3", "HARD": "L4"}
# An item may declare its level explicitly with `level: L1` .. `level: L8`. The declared level must agree with the
# item's difficulty, so the three-value difficulty the server uses stays meaningful (checked by the validator).
LEVEL_DIFFICULTY = {"L1": "EASY", "L2": "EASY", "L3": "MEDIUM", "L4": "HARD",
                    "L5": "HARD", "L6": "HARD", "L7": "HARD", "L8": "HARD"}


def item_level(item: dict) -> str | None:
    """The Level 3 level of an item: its explicit `level` when valid, otherwise mapped from difficulty."""
    declared = item.get("level")
    if declared in LEVEL_DIFFICULTY:
        return declared
    return DIFFICULTY_LEVEL.get(item.get("difficulty"))
LEVEL_NAMES = {
    "L1": "Beginner",
    "L2": "Basic",
    "L3": "Intermediate",
    "L4": "Advanced",
    "L5": "Senior Engineer",
    "L6": "Lead Engineer",
    "L7": "Architect",
    "L8": "Engineering Manager",
}

TARGET_PERCENT = 95.0

_CONCEPT_KEYS = {"id", "name", "versions", "micro"}
_MICRO_KEYS = {"id", "name", "versions"}


@dataclass(frozen=True)
class Leaf:
    id: str
    name: str
    domain: str
    topic: str
    subtopic: str
    versions: tuple[str, ...]
    parent: str | None = None


@dataclass
class TechMap:
    technology: str
    versions: tuple[str, ...]
    leaves: dict[str, Leaf] = field(default_factory=dict)
    parents: dict[str, list[str]] = field(default_factory=dict)  # non-leaf id -> child leaf ids

    def is_parent(self, concept_id: str) -> bool:
        return concept_id in self.parents


def parse_map(data: dict, source: str) -> tuple[TechMap | None, list[str]]:
    """Builds a TechMap from parsed YAML. Returns (map, errors); map is None if the file is unusable."""
    errors: list[str] = []
    if not isinstance(data, dict):
        return None, [f"{source}: top level must be a mapping"]
    tech = data.get("technology")
    if tech not in MAP_FILES:
        return None, [f"{source}: technology {tech!r} has no concept map (expected one of {sorted(MAP_FILES)})"]
    allowed = set(ALLOWED_VERSIONS[tech])
    versions = data.get("versions")
    if not isinstance(versions, list) or not versions:
        return None, [f"{source}: versions must be a non-empty list"]
    versions = tuple(str(v) for v in versions)
    if set(versions) - allowed:
        return None, [f"{source}: versions {sorted(set(versions) - allowed)} are not allowed for {tech}"]

    tech_map = TechMap(technology=tech, versions=versions)
    domains = data.get("domains")
    if not isinstance(domains, list) or not domains:
        return None, [f"{source}: domains must be a non-empty list"]

    seen: set[str] = set()

    def check_id(value, where: str) -> str | None:
        if not isinstance(value, str) or not ID_PATTERN.match(value):
            errors.append(f"{source}: {where} id {value!r} must match {ID_PATTERN.pattern}")
            return None
        if not value.startswith(tech + "."):
            errors.append(f"{source}: id {value} must start with {tech}.")
        if value in seen:
            errors.append(f"{source}: duplicate id {value}")
        seen.add(value)
        return value

    def check_versions(value, where: str, within: tuple[str, ...] | None) -> tuple[str, ...]:
        if not isinstance(value, list) or not value:
            errors.append(f"{source}: {where} needs a non-empty versions list")
            return ()
        listed = tuple(str(v) for v in value)
        bad = [v for v in listed if v not in versions]
        if bad:
            errors.append(f"{source}: {where} lists versions {bad} that the map does not use")
        if within is not None and set(listed) - set(within):
            errors.append(f"{source}: {where} lists versions {sorted(set(listed) - set(within))} "
                          f"outside its parent concept")
        return listed

    def check_name(node: dict, where: str) -> str:
        name = node.get("name")
        if not isinstance(name, str) or not name.strip():
            errors.append(f"{source}: {where} needs a name")
            return ""
        return name

    for domain in domains:
        if not isinstance(domain, dict) or not check_name(domain, "domain"):
            errors.append(f"{source}: every domain needs a name")
            continue
        dname = domain["name"]
        topics = domain.get("topics") or []
        if not topics:
            errors.append(f"{source}: domain {dname} has no topics")
        for topic in topics:
            tname = check_name(topic, f"topic in {dname}")
            subtopics = topic.get("subtopics") or []
            if not subtopics:
                errors.append(f"{source}: topic {tname} has no subtopics")
            for sub in subtopics:
                sname = check_name(sub, f"subtopic in {tname}")
                concepts = sub.get("concepts") or []
                if not concepts:
                    errors.append(f"{source}: subtopic {sname} has no concepts")
                for concept in concepts:
                    _add_concept(tech_map, concept, dname, tname, sname, check_id, check_versions,
                                 check_name, errors, source)

    if errors:
        return None, errors
    return tech_map, []


def _add_concept(tech_map, concept, dname, tname, sname, check_id, check_versions, check_name, errors, source):
    if not isinstance(concept, dict):
        errors.append(f"{source}: concept entries must be mappings")
        return
    unknown = set(concept) - _CONCEPT_KEYS
    if unknown:
        errors.append(f"{source}: concept {concept.get('id')} has unknown keys {sorted(unknown)}")
    cid = check_id(concept.get("id"), "concept")
    cname = check_name(concept, f"concept {cid}")
    cversions = check_versions(concept.get("versions"), f"concept {cid}", None)
    micro = concept.get("micro")
    if micro is None:
        if cid:
            tech_map.leaves[cid] = Leaf(cid, cname, dname, tname, sname, cversions)
        return
    if not isinstance(micro, list) or not micro:
        errors.append(f"{source}: micro for {cid} must be a non-empty list")
        return
    children = []
    for child in micro:
        if not isinstance(child, dict):
            errors.append(f"{source}: micro-concept entries under {cid} must be mappings")
            continue
        extra = set(child) - _MICRO_KEYS
        if extra:
            errors.append(f"{source}: micro-concept {child.get('id')} has unknown keys {sorted(extra)}")
        mid = check_id(child.get("id"), "micro-concept")
        mname = check_name(child, f"micro-concept {mid}")
        mversions = (check_versions(child["versions"], f"micro-concept {mid}", cversions)
                     if "versions" in child else cversions)
        if mid:
            tech_map.leaves[mid] = Leaf(mid, mname, dname, tname, sname, mversions, parent=cid)
            children.append(mid)
    if cid:
        tech_map.parents[cid] = children


def load_map(path: Path) -> tuple[TechMap | None, list[str]]:
    try:
        data = yaml.safe_load(path.read_text(encoding="utf-8"))
    except (OSError, yaml.YAMLError) as exc:
        return None, [f"{path.name}: cannot read map: {exc}"]
    return parse_map(data, path.name)


def load_maps(coverage_dir: Path = COVERAGE_DIR) -> tuple[dict[str, TechMap], list[str]]:
    """Loads every map. Returns (maps by technology, errors). A missing map file is an error."""
    maps: dict[str, TechMap] = {}
    errors: list[str] = []
    for tech, filename in MAP_FILES.items():
        path = coverage_dir / filename
        if not path.exists():
            errors.append(f"missing concept map {path}")
            continue
        tech_map, map_errors = load_map(path)
        errors.extend(map_errors)
        if tech_map is not None:
            maps[tech] = tech_map
    # Ids must be unique across technologies too (the prefix already makes this true; keep it explicit).
    all_ids = [leaf for m in maps.values() for leaf in m.leaves] + [p for m in maps.values() for p in m.parents]
    for dup in sorted({i for i in all_ids if all_ids.count(i) > 1}):
        errors.append(f"concept id {dup} appears more than once across maps")
    return maps, errors


def tag_problems(item: dict, maps: dict[str, TechMap]) -> list[str]:
    """Problems with an item's `concepts` field. Returns [] when the field is absent or valid."""
    if "concepts" not in item:
        return []
    tags = item["concepts"]
    tech = item.get("technology")
    if not isinstance(tags, list) or not tags:
        return ["concepts must be a non-empty list of concept ids (remove the field if there are none)"]
    tech_map = maps.get(tech)
    if tech_map is None:
        return [f"concepts are given but technology {tech!r} has no concept map"]
    item_versions = [str(v) for v in (item.get("versions") or [])]
    problems = []
    seen: set[str] = set()
    for tag in tags:
        if not isinstance(tag, str):
            problems.append(f"concept {tag!r} is not a string")
            continue
        if tag in seen:
            problems.append(f"concept {tag} is listed twice")
            continue
        seen.add(tag)
        leaf = tech_map.leaves.get(tag)
        if leaf is None:
            if tech_map.is_parent(tag):
                children = ", ".join(tech_map.parents[tag])
                problems.append(f"concept {tag} is a parent; tag one of its children instead: {children}")
            else:
                problems.append(f"concept {tag} is not in the {tech} map")
            continue
        not_applicable = [v for v in item_versions if v not in leaf.versions]
        if not_applicable:
            problems.append(f"concept {tag} does not apply to versions {not_applicable}")
    return problems


@dataclass
class Metric:
    name: str
    achieved: int
    possible: int
    definition: str

    @property
    def percent(self) -> float:
        return 100.0 * self.achieved / self.possible if self.possible else 0.0

    @property
    def complete(self) -> bool:
        return self.percent >= TARGET_PERCENT


@dataclass
class Analysis:
    technology: str
    leaves: list[Leaf]
    published: int
    tagged: int
    untagged_ids: list[str]
    unmapped_types: Counter
    leaf_items: Counter
    leaf_formats: dict[str, set[str]]
    leaf_levels: dict[str, set[str]]
    leaf_versions: dict[str, set[str]]
    format_items: Counter
    level_items: Counter
    metrics: dict[str, Metric]
    version_rows: list[tuple[str, int, int]]

    def leaves_with_format(self, fmt: str) -> int:
        return sum(1 for leaf in self.leaves if fmt in self.leaf_formats.get(leaf.id, set()))

    def leaves_with_level(self, level: str) -> int:
        return sum(1 for leaf in self.leaves if level in self.leaf_levels.get(leaf.id, set()))


def analyse(tech_map: TechMap, items: list[dict]) -> Analysis:
    """Computes every metric for one technology from raw item dicts (any status)."""
    leaves = list(tech_map.leaves.values())
    published = [i for i in items
                 if i.get("technology") == tech_map.technology and i.get("status") == "PUBLISHED"]
    tagged_items = [i for i in published if "concepts" in i and not tag_problems(i, {tech_map.technology: tech_map})]
    untagged_ids = sorted(str(i.get("id")) for i in published if "concepts" not in i)

    unmapped = Counter()
    leaf_items: Counter = Counter()
    leaf_formats: dict[str, set[str]] = {leaf.id: set() for leaf in leaves}
    leaf_levels: dict[str, set[str]] = {leaf.id: set() for leaf in leaves}
    leaf_versions: dict[str, set[str]] = {leaf.id: set() for leaf in leaves}
    format_items: Counter = Counter()
    level_items: Counter = Counter()

    for item in tagged_items:
        fmt = ITEM_TYPE_FORMAT.get(item.get("type"))
        level = item_level(item)
        if fmt is None:
            unmapped[str(item.get("type"))] += 1
        else:
            format_items[fmt] += 1
        if level is not None:
            level_items[level] += 1
        item_versions = {str(v) for v in item.get("versions") or []}
        for tag in item["concepts"]:
            leaf_items[tag] += 1
            if fmt is not None:
                leaf_formats[tag].add(fmt)
            if level is not None:
                leaf_levels[tag].add(level)
            leaf_versions[tag] |= item_versions & set(tech_map.leaves[tag].versions)

    covered = [leaf for leaf in leaves if leaf_items[leaf.id] > 0]
    total_leaves = len(leaves)
    version_rows = []
    for version in tech_map.versions:
        applicable = [leaf for leaf in leaves if version in leaf.versions]
        done = [leaf for leaf in applicable if version in leaf_versions[leaf.id]]
        version_rows.append((version, len(done), len(applicable)))

    coding = sum(1 for leaf in leaves if "CODING_CHALLENGE" in leaf_formats[leaf.id])
    metrics = {
        "concept": Metric(
            "Concept coverage", len(covered), total_leaves,
            "Countable leaves with at least one published, validly tagged item / all countable leaves."),
        "type": Metric(
            "Question type coverage", sum(len(leaf_formats[l.id]) for l in leaves),
            total_leaves * len(L2_FORMATS),
            "Pairs (leaf, Level 2 format) with at least one item / (leaves x 14 formats)."),
        "difficulty": Metric(
            "Difficulty coverage", sum(len(leaf_levels[l.id]) for l in leaves),
            total_leaves * len(LEVEL_NAMES),
            "Pairs (leaf, Level 3 level) reached by an item, through its declared `level` or else the EASY/MEDIUM/HARD mapping / (leaves x 8 levels)."),
        "version": Metric(
            "Version coverage", sum(len(leaf_versions[l.id]) for l in leaves),
            sum(len(l.versions) for l in leaves),
            "Pairs (leaf, applicable version) that an item covers / all applicable (leaf, version) pairs."),
        "coding": Metric(
            "Coding challenge coverage", coding, total_leaves,
            "Countable leaves with at least one CODING_CHALLENGE item / all countable leaves."),
    }
    return Analysis(
        technology=tech_map.technology,
        leaves=leaves,
        published=len(published),
        tagged=len(tagged_items),
        untagged_ids=untagged_ids,
        unmapped_types=unmapped,
        leaf_items=leaf_items,
        leaf_formats=leaf_formats,
        leaf_levels=leaf_levels,
        leaf_versions=leaf_versions,
        format_items=format_items,
        level_items=level_items,
        metrics=metrics,
        version_rows=version_rows,
    )
