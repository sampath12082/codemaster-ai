#!/usr/bin/env python3
"""
Validate content/ YAML items before they can be seeded or published.

Checks, for every item:
  - required fields and allowed values
  - unique ids
  - version tags are allowed for the technology
  - no hidden Java test argument appears in the learner-visible statement or examples

For Java items (grader: java-driver), it also:
  - writes the reference solution into Solution.java
  - generates a Driver that runs every test with Objects.deepEquals
  - compiles and runs it with javac and java, and fails the item if any test fails

Items whose grader is not implemented yet are reported as SKIPPED, never as passed.

Usage: python3 scripts/validate-content.py [content_dir]
Exit code is 1 if any item fails.
"""

from __future__ import annotations

import re
import subprocess
import sys
import tempfile
from pathlib import Path

import yaml

ALLOWED_TECHNOLOGIES = {"JAVA", "SPRING_BOOT", "SQL_SERVER", "PYTHON"}
ALLOWED_VERSIONS = {
    "JAVA": {"8", "11", "17", "21"},
    "SPRING_BOOT": {"2.5", "2.7", "3.0", "3.2", "3.5"},
    "SQL_SERVER": {"2016", "2019", "2022"},
    "PYTHON": {"3.8", "3.9", "3.10", "3.11", "3.12"},
}
ALLOWED_DIFFICULTY = {"EASY", "MEDIUM", "HARD"}
ALLOWED_STATUS = {"DRAFT", "REVIEW", "PUBLISHED", "RETIRED"}
REQUIRED = ["id", "technology", "versions", "type", "difficulty", "title", "skills",
            "objectives", "statement", "examples", "tests", "reference_solution",
            "grader", "status"]

DRIVER_IMPORTS = "import java.util.*;\nimport java.util.function.*;\nimport java.util.stream.*;\n"


def method_name(signature: str) -> str:
    match = re.search(r"(\w+)\s*\(", signature)
    if not match:
        raise ValueError(f"cannot find method name in signature: {signature!r}")
    return match.group(1)


def schema_errors(item: dict) -> list[str]:
    errors = []
    for key in REQUIRED:
        if key not in item or item[key] in (None, "", []):
            errors.append(f"missing or empty field '{key}'")
    if errors:
        return errors

    tech = item["technology"]
    if tech not in ALLOWED_TECHNOLOGIES:
        errors.append(f"unknown technology {tech!r}")
    else:
        bad = [v for v in item["versions"] if str(v) not in ALLOWED_VERSIONS[tech]]
        if bad:
            errors.append(f"versions {bad} not allowed for {tech}")
    if item["difficulty"] not in ALLOWED_DIFFICULTY:
        errors.append(f"difficulty {item['difficulty']!r} not in {sorted(ALLOWED_DIFFICULTY)}")
    if item["status"] not in ALLOWED_STATUS:
        errors.append(f"status {item['status']!r} not in {sorted(ALLOWED_STATUS)}")
    for ex in item["examples"]:
        if "input" not in ex or "output" not in ex:
            errors.append("every example needs 'input' and 'output'")
            break
    for test in item["tests"]:
        if "hidden" not in test:
            errors.append("every test needs 'hidden: true|false'")
            break
    return errors


def hidden_leak_errors(item: dict) -> list[str]:
    """A hidden Java test argument must not appear in what the learner can read."""
    if item["grader"] != "java-driver":
        return []
    visible = item["statement"] + " " + " ".join(
        f"{ex['input']} {ex['output']}" for ex in item["examples"])
    leaks = []
    for test in item["tests"]:
        if test.get("hidden") and str(test["args"]) in visible:
            leaks.append(f"hidden test args leak into statement: {test['args']!r}")
    return leaks


def build_java(item: dict, workdir: Path) -> None:
    (workdir / "Solution.java").write_text(
        DRIVER_IMPORTS + "public class Solution {\n" + item["reference_solution"] + "\n}\n",
        encoding="utf-8")
    name = method_name(item["signature"])
    checks = []
    for i, test in enumerate(item["tests"]):
        checks.append(
            f"        try {{\n"
            f"            Object got = new Solution().{name}({test['args']});\n"
            f"            Object exp = {test['expected']};\n"
            f"            if (Objects.deepEquals(got, exp)) passed++; else failed++;\n"
            f"        }} catch (Throwable t) {{ failed++; }}  // test {i}\n")
    driver = (
        DRIVER_IMPORTS
        + "public class Driver {\n"
        + "    public static void main(String[] args) {\n"
        + "        int passed = 0, failed = 0;\n"
        + "".join(checks)
        + "        System.out.println(\"PASSED \" + passed + \" FAILED \" + failed);\n"
        + "    }\n}\n")
    (workdir / "Driver.java").write_text(driver, encoding="utf-8")


def run_java(item: dict) -> list[str]:
    with tempfile.TemporaryDirectory(prefix="cm-validate-") as tmp:
        workdir = Path(tmp)
        build_java(item, workdir)
        compiled = subprocess.run(
            ["javac", "-d", str(workdir), str(workdir / "Solution.java"), str(workdir / "Driver.java")],
            capture_output=True, text=True)
        if compiled.returncode != 0:
            return [f"compile failed: {compiled.stderr.strip()[:500]}"]
        ran = subprocess.run(
            ["java", "-cp", str(workdir), "Driver"],
            capture_output=True, text=True, timeout=60)
        match = re.search(r"PASSED (\d+) FAILED (\d+)", ran.stdout)
        if not match:
            return [f"driver produced no result: {ran.stderr.strip()[:500]}"]
        passed, failed = int(match.group(1)), int(match.group(2))
        if failed or passed != len(item["tests"]):
            return [f"{failed} of {len(item['tests'])} tests failed"]
        return []


def main() -> int:
    content = Path(sys.argv[1] if len(sys.argv) > 1 else "content")
    files = sorted(content.rglob("*.yml"))
    if not files:
        print(f"no content files under {content}")
        return 1

    seen_ids: set[str] = set()
    failures = 0
    for path in files:
        try:
            item = yaml.safe_load(path.read_text(encoding="utf-8"))
        except yaml.YAMLError as exc:
            print(f"FAIL  {path}: invalid YAML: {exc}")
            failures += 1
            continue

        problems = schema_errors(item)
        item_id = item.get("id", path.stem)
        if item_id in seen_ids:
            problems.append("duplicate id")
        seen_ids.add(item_id)
        problems += hidden_leak_errors(item) if not problems else []

        if problems:
            print(f"FAIL  {item_id}: " + "; ".join(problems))
            failures += 1
            continue

        grader = item["grader"]
        if grader == "java-driver":
            run_problems = run_java(item)
            if run_problems:
                print(f"FAIL  {item_id}: " + "; ".join(run_problems))
                failures += 1
            else:
                print(f"PASS  {item_id}: {len(item['tests'])} tests ran against the reference solution")
        else:
            print(f"SKIP  {item_id}: grader '{grader}' is not implemented yet, so nothing was executed")

    print(f"\n{len(files)} items, {failures} failed")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
