#!/usr/bin/env python3
"""
Validate content/ YAML items before they can be seeded or published.

Checks, for every item:
  - required fields and allowed values
  - unique ids
  - version tags are allowed for the technology
  - no hidden Java test argument appears in the learner-visible statement or examples

For quiz items (grader: quiz), it checks the answer format: the quiz type, option counts, unique options,
valid answer indexes, a boolean for true/false, exactly one blank and no accepted answer in the statement,
and a required explanation. Quiz items are not run; the server validates the same rules when it starts.
AWS items must link to docs.aws.amazon.com.

For Java items (grader: java-driver), it also:
  - writes the reference solution into Solution.java
  - generates a Driver that runs every test with Objects.deepEquals
  - compiles and runs it with javac and java, and fails the item if any test fails

Items whose grader is not implemented yet are reported as SKIPPED, never as passed.

Usage: python3 scripts/validate-content.py [content_dir]
Exit code is 1 if any item fails.
"""

from __future__ import annotations

import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import uuid
import xml.etree.ElementTree as ET
from pathlib import Path

import yaml

import coverage_model

SPRING_GRADER = Path(__file__).resolve().parent.parent / "tools" / "spring-grader"
SPRING_SECURITY_GRADER = Path(__file__).resolve().parent.parent / "tools" / "spring-grader-security"
SPRING_HARNESSES = {
    "spring-mockmvc": SPRING_GRADER,
    "spring-mockmvc-security": SPRING_SECURITY_GRADER,
}

ALLOWED_TECHNOLOGIES = {"JAVA", "SPRING_BOOT", "SQL_SERVER", "PYTHON", "AWS", "ENGINEERING_MANAGEMENT",
                        "DISTRIBUTED_SYSTEMS", "SOLUTION_ARCHITECTURE"}
ALLOWED_VERSIONS = {
    "JAVA": {"8", "11", "17", "21"},
    "SPRING_BOOT": {"2.5", "2.7", "3.0", "3.2", "3.5"},
    "SQL_SERVER": {"2016", "2019", "2022"},
    "PYTHON": {"3.8", "3.9", "3.10", "3.11", "3.12"},
    "AWS": {"CURRENT"},
    "ENGINEERING_MANAGEMENT": {"CURRENT"},
    "DISTRIBUTED_SYSTEMS": {"CURRENT"},
    "SOLUTION_ARCHITECTURE": {"CURRENT"},
}
ALLOWED_DIFFICULTY = {"EASY", "MEDIUM", "HARD"}
ALLOWED_STATUS = {"PUBLISHED", "RETIRED"}
# Optional override of the default time limit. Defaults live in services/core-api TimeLimits.java.
MAX_TIME_LIMIT_MINUTES = 180
REQUIRED = ["id", "technology", "versions", "type", "difficulty", "title", "skills",
            "objectives", "statement", "examples", "tests", "reference_solution",
            "grader", "status"]
# Manual-review items have a model answer in reference_solution and no executable tests.
MANUAL_REVIEW = "manual-review"

# Quiz items (grader: quiz) are auto-graded on the server. They have no tests, no reference solution and
# no examples; the answer key lives in the quiz block. Keep in step with services/core-api quiz/QuizParser.java.
QUIZ = "quiz"
QUIZ_REQUIRED = ["id", "technology", "versions", "type", "difficulty", "title", "skills",
                 "objectives", "statement", "grader", "status", "quiz"]
QUIZ_TYPES = {"MCQ", "MULTI_SELECT", "TRUE_FALSE", "FILL_BLANK", "OUTPUT_PREDICTION"}
QUIZ_ALLOWED_KEYS = {
    "MCQ": {"options", "answer", "explanation", "snippet"},
    "MULTI_SELECT": {"options", "answer", "explanation", "snippet"},
    "OUTPUT_PREDICTION": {"options", "answer", "explanation", "snippet"},
    "TRUE_FALSE": {"answer", "explanation", "snippet"},
    "FILL_BLANK": {"accepted_answers", "explanation", "snippet"},
}
QUIZ_MIN_OPTIONS, QUIZ_MAX_OPTIONS = 3, 6
QUIZ_MAX_BLANK_CHARS = 60
BLANK_MARKER = re.compile(r"_{4,}")
AWS_DOCS_PREFIX = "https://docs.aws.amazon.com/"


def normalise(text: str) -> str:
    """Same rule as QuizGrader.normalize in the server: trim, collapse whitespace, lower-case."""
    return " ".join(text.split()).lower()


def quiz_errors(item: dict) -> list[str]:
    kind = item["type"]
    if kind not in QUIZ_TYPES:
        return [f"type {kind!r} is not a quiz type; use one of {sorted(QUIZ_TYPES)}"]
    quiz = item.get("quiz")
    if not isinstance(quiz, dict):
        return ["quiz block is required"]
    errors = []
    unknown = set(quiz) - QUIZ_ALLOWED_KEYS[kind]
    if unknown:
        errors.append(f"unknown keys {sorted(unknown)} in the quiz block for {kind}")
    explanation = quiz.get("explanation")
    if not isinstance(explanation, str) or not explanation.strip():
        errors.append("explanation is required")
    if "snippet" in quiz and (not isinstance(quiz["snippet"], str) or not quiz["snippet"].strip()):
        errors.append("snippet must be non-blank text")
    if kind == "OUTPUT_PREDICTION" and "snippet" not in quiz:
        errors.append("OUTPUT_PREDICTION needs a snippet to predict")

    if kind in ("MCQ", "MULTI_SELECT", "OUTPUT_PREDICTION"):
        options = quiz.get("options")
        if not isinstance(options, list) or not QUIZ_MIN_OPTIONS <= len(options) <= QUIZ_MAX_OPTIONS:
            return errors + [f"options must be a list of {QUIZ_MIN_OPTIONS} to {QUIZ_MAX_OPTIONS} entries"]
        if any(not isinstance(o, str) or not o.strip() for o in options):
            errors.append("every option must be non-blank text")
        else:
            seen = set()
            for o in options:
                if normalise(o) in seen:
                    errors.append(f"duplicate option {o!r} (case and spacing are ignored)")
                seen.add(normalise(o))
        answer = quiz.get("answer")
        if kind == "MULTI_SELECT":
            if not isinstance(answer, list) or not all(type(i) is int and 0 <= i < len(options) for i in answer):
                errors.append(f"answer must be a list of option indexes from 0 to {len(options) - 1}")
            elif len(set(answer)) != len(answer):
                errors.append("answer lists an option twice")
            elif not 2 <= len(set(answer)) < len(options):
                errors.append("multi-select needs at least 2 correct options and at least 1 wrong one")
        elif type(answer) is not int or not 0 <= answer < len(options):
            errors.append(f"answer must be an option index from 0 to {len(options) - 1}")

    if kind == "TRUE_FALSE" and type(quiz.get("answer")) is not bool:
        errors.append("answer must be true or false")

    if kind == "FILL_BLANK":
        statement = item["statement"]
        if len(BLANK_MARKER.findall(statement)) != 1:
            errors.append("the statement must contain exactly one blank, written as ____")
        accepted = quiz.get("accepted_answers")
        if not isinstance(accepted, list) or not accepted:
            errors.append("accepted_answers must be a non-empty list")
        else:
            seen = set()
            for a in accepted:
                if not isinstance(a, str) or not a.strip():
                    errors.append("every accepted answer must be non-blank text")
                    continue
                n = normalise(a)
                if len(n) > QUIZ_MAX_BLANK_CHARS:
                    errors.append(f"accepted answer {a!r} is longer than {QUIZ_MAX_BLANK_CHARS} characters")
                if n in seen:
                    errors.append(f"duplicate accepted answer {a!r}")
                seen.add(n)
                if re.search(r"(?<!\w)" + re.escape(n) + r"(?!\w)", normalise(statement)):
                    errors.append(f"accepted answer {a!r} appears in the statement")
                if re.search(r"(?<!\w)" + re.escape(n) + r"(?!\w)", normalise(item["id"])):
                    errors.append(f"accepted answer {a!r} appears in the item id, which learners can read")
    return errors



DRIVER_IMPORTS = (
    "import java.util.*;\n"
    "import java.util.concurrent.*;\n"
    "import java.util.concurrent.atomic.*;\n"
    "import java.util.function.*;\n"
    "import java.util.stream.*;\n")


def method_name(signature: str) -> str:
    match = re.search(r"(\w+)\s*\(", signature)
    if not match:
        raise ValueError(f"cannot find method name in signature: {signature!r}")
    return match.group(1)


def schema_errors(item: dict) -> list[str]:
    errors = []
    if item.get("grader") == QUIZ:
        required = QUIZ_REQUIRED
    else:
        required = [k for k in REQUIRED if not (k == "tests" and item.get("grader") == MANUAL_REVIEW)]
    for key in required:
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
    if "level" in item:
        level = item["level"]
        if level not in coverage_model.LEVEL_DIFFICULTY:
            errors.append(f"level {level!r} not in {sorted(coverage_model.LEVEL_DIFFICULTY)}")
        elif coverage_model.LEVEL_DIFFICULTY[level] != item["difficulty"]:
            errors.append(f"level {level} needs difficulty {coverage_model.LEVEL_DIFFICULTY[level]}, "
                          f"not {item['difficulty']}")
    if item["status"] not in ALLOWED_STATUS:
        errors.append(f"status {item['status']!r} not in {sorted(ALLOWED_STATUS)}")
    if "time_limit_minutes" in item:
        minutes = item["time_limit_minutes"]
        # type() rather than isinstance(): bool is a subclass of int.
        if type(minutes) is not int or not 1 <= minutes <= MAX_TIME_LIMIT_MINUTES:
            errors.append(f"time_limit_minutes {minutes!r} must be a whole number from 1 to {MAX_TIME_LIMIT_MINUTES}")
    for ex in item.get("examples") or []:
        if "input" not in ex or "output" not in ex:
            errors.append("every example needs 'input' and 'output'")
            break
    for test in item.get("tests") or []:
        if "hidden" not in test:
            errors.append("every test needs 'hidden: true|false'")
            break
    if tech == "AWS":
        links = item.get("reference_links") or []
        if not links or any(not str(link).startswith(AWS_DOCS_PREFIX) for link in links):
            errors.append("AWS items need reference_links that start with " + AWS_DOCS_PREFIX)
    if item.get("grader") == QUIZ and not errors:
        errors += quiz_errors(item)
    errors += assessment_errors(item)
    return errors


# The optional assessment block: reviewer notes shown after a learner submits the question.
# Keep in step with services/core-api assessment/AssessmentParser.java.
ASSESSMENT_KEYS = {"probes", "concepts", "time_complexity", "space_complexity", "edge_cases", "follow_ups"}
ASSESSMENT_LIMITS = {  # key: (min entries, max entries, max characters per entry)
    "concepts": (1, 8, 80),
    "edge_cases": (1, 8, 240),
    "follow_ups": (1, 6, 240),
}
ASSESSMENT_PROBES_CHARS = 400
ASSESSMENT_COMPLEXITY_CHARS = 60


def assessment_text(assessment: dict) -> list[str]:
    """Every string in the block, flattened, for the leak checks."""
    out = []
    for value in assessment.values():
        if isinstance(value, list):
            out.extend(str(v) for v in value)
        else:
            out.append(str(value))
    return out


def assessment_errors(item: dict) -> list[str]:
    """Shape of the assessment block. Missing block is fine; a present one must be complete and well formed."""
    if "assessment" not in item:
        return []
    block = item["assessment"]
    if not isinstance(block, dict):
        return ["assessment must be a mapping"]
    errors = [f"unknown key '{key}' in assessment" for key in block if key not in ASSESSMENT_KEYS]
    for key in ("probes", "time_complexity", "space_complexity"):
        value = block.get(key)
        if not isinstance(value, str) or not value.strip():
            errors.append(f"assessment.{key} is required and must be text")
        elif len(value) > (ASSESSMENT_PROBES_CHARS if key == "probes" else ASSESSMENT_COMPLEXITY_CHARS):
            errors.append(f"assessment.{key} is too long")
        elif key != "probes" and "O(" not in value:
            errors.append(f"assessment.{key} must state a Big-O bound such as O(n)")
    for key, (low, high, max_chars) in ASSESSMENT_LIMITS.items():
        value = block.get(key)
        if not isinstance(value, list) or not low <= len(value) <= high:
            errors.append(f"assessment.{key} must be a list of {low} to {high} entries")
            continue
        for entry in value:
            if not isinstance(entry, str) or not entry.strip():
                errors.append(f"assessment.{key} entries must be non-blank text")
                break
            if len(entry) > max_chars:
                errors.append(f"an assessment.{key} entry is longer than {max_chars} characters")
                break
    return errors


def _quotes_fragment(fragment: str, all_text: str, prose: str) -> bool:
    """Long fragments are matched anywhere. Short ones (a single digit, say) only as whole words in the prose."""
    fragment = fragment.strip()
    if not fragment:
        return False
    if len(fragment) >= 3:
        return fragment in all_text
    return re.search(rf"(?<![A-Za-z0-9]){re.escape(fragment)}(?![A-Za-z0-9])", prose) is not None


def assessment_leak_errors(item: dict) -> list[str]:
    """
    Notes are general. They must not quote hidden test inputs or expected values, a quiz answer, or a line of the
    reference solution. Complexity fields may name n or 1 inside O(...), so short fragments match whole words only
    in the prose fields.
    """
    block = item.get("assessment")
    if not isinstance(block, dict):
        return []
    prose = " ".join(assessment_text({k: v for k, v in block.items()
                                       if k not in ("time_complexity", "space_complexity")}))
    all_text = " ".join(assessment_text(block))
    leaks = []

    fragments = []
    if item.get("grader") in ("java-driver", "python-unittest"):
        for test in item.get("tests") or []:
            if test.get("hidden"):
                fragments += [str(test.get("args", "")), str(test.get("expected", ""))]
    if item.get("grader") == "quiz":
        quiz = item.get("quiz") or {}
        options = quiz.get("options") or []
        answer = quiz.get("answer")
        if isinstance(answer, int) and not isinstance(answer, bool) and 0 <= answer < len(options):
            fragments.append(str(options[answer]))
        if isinstance(answer, list):
            fragments += [str(options[i]) for i in answer if isinstance(i, int) and 0 <= i < len(options)]
        fragments += [str(a) for a in quiz.get("accepted_answers") or []]
    for fragment in fragments:
        if _quotes_fragment(fragment, all_text, prose):
            leaks.append(f"assessment quotes a hidden test or answer: {fragment!r}")

    solution_lines = [" ".join(line.split()) for line in str(item.get("reference_solution") or "").splitlines()]
    normal_text = " ".join(all_text.split())
    for line in solution_lines:
        if len(line) >= 30 and line in normal_text:
            leaks.append("assessment copies a line of the reference solution")
            break
    return leaks


def hidden_leak_errors(item: dict) -> list[str]:
    """A hidden test argument must not appear in what the learner can read."""
    if item["grader"] not in ("java-driver", "python-unittest"):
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


def run_python(item: dict) -> list[str]:
    """Runs the reference solution against generated unittest cases, using only the local interpreter."""
    name = method_name(item["signature"])
    with tempfile.TemporaryDirectory(prefix="cm-validate-") as tmp:
        workdir = Path(tmp)
        (workdir / "solution.py").write_text(item["reference_solution"], encoding="utf-8")
        lines = [f"from solution import {name}", "import unittest", "",
                 "class GeneratedTest(unittest.TestCase):"]
        for i, test in enumerate(item["tests"]):
            lines.append(f"    def test_{i}(self):")
            lines.append(f"        self.assertEqual({name}({test['args']}), {test['expected']})")
        lines.append("")
        (workdir / "test_generated.py").write_text("\n".join(lines), encoding="utf-8")
        ran = subprocess.run(
            [sys.executable, "-m", "unittest", "-q", "test_generated"],
            cwd=workdir, capture_output=True, text=True, timeout=60)
        output = ran.stderr + ran.stdout
        match = re.search(r"Ran (\d+) tests?", output)
        if ran.returncode != 0 or not match or int(match.group(1)) != len(item["tests"]):
            return [f"unittest run failed: {output.strip()[-500:]}"]
        return []


SQL_IMAGE = "mcr.microsoft.com/mssql/server:2022-latest"
# The same script the server runs (runner/SqlServerScript).
SQL_SCRIPT = Path(__file__).resolve().parent.parent / "services/core-api/src/main/resources/sql/run.sh"


def sql_cell(value) -> str:
    """A cell as sqlcmd prints it, matching how the server reads the expected rows."""
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "true" if value else "false"
    return str(value)


def run_sql(item: dict) -> list[str]:
    """Runs the reference query in a throwaway SQL Server container with the grader's isolation flags.

    The flags mirror DockerCommand.buildSql, so change them together.
    """
    name = f"cm-validate-{uuid.uuid4()}"
    with tempfile.TemporaryDirectory(prefix="cm-validate-") as tmp:
        workdir = Path(tmp)
        (workdir / "setup.sql").write_text(item["setup"], encoding="utf-8", newline="\n")
        (workdir / "solution.sql").write_text(item["reference_solution"], encoding="utf-8", newline="\n")
        (workdir / "run.sh").write_text(SQL_SCRIPT.read_text(encoding="utf-8"), encoding="utf-8", newline="\n")
        command = ["docker", "run", "--rm", "--name", name, "--network", "none",
                   "--memory", "2048m", "--memory-swap", "2048m", "--cpus", "2", "--pids-limit", "512",
                   "--cap-drop", "ALL", "--cap-add", "NET_BIND_SERVICE",
                   "--security-opt", "no-new-privileges", "--read-only",
                   "--tmpfs", "/work:rw,size=16m,uid=10001,gid=10001",
                   "--tmpfs", "/var/opt/mssql:rw,size=512m,uid=10001,gid=10001",
                   "--tmpfs", "/tmp:rw,size=64m", "--user", "10001:10001", "--workdir", "/work",
                   "-e", "ACCEPT_EULA=Y", "-e", "MSSQL_PID=Express", "-e", "MSSQL_MEMORY_LIMIT_MB=1536",
                   "-e", "MSSQL_SA_PASSWORD", "-v", f"{workdir}:/input:ro", "--entrypoint", "sh",
                   SQL_IMAGE, "/input/run.sh"]
        environment = dict(os.environ, MSSQL_SA_PASSWORD=f"Sa1!{uuid.uuid4()}")
        try:
            ran = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", timeout=90,
                                 env=environment)
        except FileNotFoundError:
            return ["docker is not available, so the reference query was not run"]
        except subprocess.TimeoutExpired:
            subprocess.run(["docker", "rm", "-f", name], capture_output=True)
            return ["the reference query did not finish within 90 seconds"]
        if ran.returncode != 0 or "CM_ROWS\n" not in ran.stdout:
            return [f"reference query failed (exit {ran.returncode}): {(ran.stdout + ran.stderr).strip()[-500:]}"]
        rows = [[cell.strip() for cell in line.strip().split("|")]
                for line in ran.stdout.split("CM_ROWS\n", 1)[1].splitlines()
                if line.strip() and not line.strip().endswith("rows affected)")
                and not line.strip().startswith("Warning: Null value is eliminated")]
    failed = 0
    for test in item["tests"]:
        expected = [[sql_cell(c) for c in row] for row in test["rows"]]
        actual = rows
        if not test.get("ordered"):
            expected, actual = sorted(expected), sorted(rows)
        failed += expected != actual
    return [f"{failed} of {len(item['tests'])} tests failed, the query returned {rows[:10]}"] if failed else []


def jstr(value) -> str:
    """Java string literal. JSON string escaping is valid Java for these inputs."""
    return json.dumps(str(value))


def spring_test_source(item: dict) -> str:
    cases = []
    for i, test in enumerate(item["tests"]):
        method = test["method"].upper()
        if method not in {"GET", "POST", "PUT", "DELETE"}:
            raise ValueError(f"unsupported HTTP method {method!r}")
        request = f"MockMvcRequestBuilders.{method.lower()}({jstr(test['path'])})"
        if "basic_auth" in test:
            token = base64.b64encode(test["basic_auth"].encode("utf-8")).decode("ascii")
            request += f".header(\"Authorization\", {jstr('Basic ' + token)})"
        if "bearer_subject" in test:
            request += f".header(\"Authorization\", \"Bearer \" + TokenFactory.issue({jstr(test['bearer_subject'])}))"
        if "bearer_token" in test:
            request += f".header(\"Authorization\", {jstr('Bearer ' + test['bearer_token'])})"
        if "body" in test:
            request += f".contentType(MediaType.APPLICATION_JSON).content({jstr(test['body'])})"
        chain = (f"mvc.perform({request})"
                 f".andExpect(MockMvcResultMatchers.status().is({int(test['expect_status'])}))")
        for key, value in (test.get("expect_json") or {}).items():
            chain += (f".andExpect(MockMvcResultMatchers.jsonPath({jstr('$.' + key)})"
                      f".value({json.dumps(value)}))")
        cases.append(f"    @Test\n    void t{i}() throws Exception {{\n        {chain};\n    }}\n")
    return (
        "package com.codemaster;\n\n"
        "import org.junit.jupiter.api.Test;\n"
        "import org.springframework.beans.factory.annotation.Autowired;\n"
        "import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;\n"
        "import org.springframework.boot.test.context.SpringBootTest;\n"
        "import org.springframework.http.MediaType;\n"
        "import org.springframework.test.web.servlet.MockMvc;\n"
        "import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;\n"
        "import org.springframework.test.web.servlet.result.MockMvcResultMatchers;\n\n"
        "@SpringBootTest\n@AutoConfigureMockMvc\nclass GeneratedItemTest {\n"
        "    @Autowired MockMvc mvc;\n\n"
        + "\n".join(cases)
        + "}\n")


def run_spring(item: dict, harness: Path) -> list[str]:
    """Run a Spring MockMvc item in a fresh copy of the given harness, offline."""
    reference = item["reference_solution"]
    package = re.search(r"^package\s+([\w.]+);", reference, re.M)
    class_name = re.search(r"\bclass\s+(\w+)", reference)
    if not package or not class_name:
        return ["reference_solution needs a package line and a class declaration"]

    with tempfile.TemporaryDirectory(prefix="cm-spring-") as tmp:
        project = Path(tmp) / "project"
        shutil.copytree(harness, project, ignore=shutil.ignore_patterns("target"))
        source_dir = project / "src/main/java" / Path(*package.group(1).split("."))
        source_dir.mkdir(parents=True, exist_ok=True)
        (source_dir / f"{class_name.group(1)}.java").write_text(reference, encoding="utf-8")

        test_dir = project / "src/test/java/com/codemaster"
        test_dir.mkdir(parents=True, exist_ok=True)
        (test_dir / "GeneratedItemTest.java").write_text(spring_test_source(item), encoding="utf-8")

        run = subprocess.run([shutil.which("mvn") or "mvn", "-o", "-q", "-B", "test"], cwd=project,
                             capture_output=True, text=True, timeout=900)
        reports = list((project / "target/surefire-reports").glob("TEST-*GeneratedItemTest.xml"))
        if not reports:
            tail = (run.stdout + run.stderr).strip()[-600:]
            return [f"build produced no test report: {tail}"]

        cases = ET.parse(reports[0]).getroot().findall("testcase")
        failed = sum(1 for c in cases
                     if c.find("failure") is not None or c.find("error") is not None)
        if failed or len(cases) != len(item["tests"]):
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
    maps, map_errors = coverage_model.load_maps()
    for error in map_errors:
        print(f"FAIL  coverage map: {error}")
    failures += len(map_errors)
    for path in files:
        try:
            item = yaml.safe_load(path.read_text(encoding="utf-8"))
        except yaml.YAMLError as exc:
            print(f"FAIL  {path}: invalid YAML: {exc}")
            failures += 1
            continue

        problems = schema_errors(item)
        problems += coverage_model.tag_problems(item, maps)
        item_id = item.get("id", path.stem)
        if item_id in seen_ids:
            problems.append("duplicate id")
        seen_ids.add(item_id)
        problems += (hidden_leak_errors(item) + assessment_leak_errors(item)) if not problems else []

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
        elif grader == "python-unittest":
            py_problems = run_python(item)
            if py_problems:
                print(f"FAIL  {item_id}: " + "; ".join(py_problems))
                failures += 1
            else:
                print(f"PASS  {item_id}: {len(item['tests'])} unittest cases ran against the reference solution")
        elif grader == "sql-server-docker":
            sql_problems = run_sql(item)
            if sql_problems:
                print(f"FAIL  {item_id}: " + "; ".join(sql_problems))
                failures += 1
            else:
                print(f"PASS  {item_id}: {len(item['tests'])} result sets matched the reference query")
        elif grader in SPRING_HARNESSES:
            spring_problems = run_spring(item, SPRING_HARNESSES[grader])
            if spring_problems:
                print(f"FAIL  {item_id}: " + "; ".join(spring_problems))
                failures += 1
            else:
                print(f"PASS  {item_id}: {len(item['tests'])} MockMvc tests ran against the reference solution")
        elif grader == QUIZ:
            kind = item["type"]
            count = len(item["quiz"].get("options") or item["quiz"].get("accepted_answers") or [])
            print(f"PASS  {item_id}: quiz format ok ({kind}, {count} choices or answers; not run, "
                  "the server checks the same rules at startup)")
        elif grader == MANUAL_REVIEW:
            print(f"SKIP  {item_id}: schema checked, manual review pending, nothing was executed")
        else:
            print(f"SKIP  {item_id}: grader '{grader}' is not implemented yet, so nothing was executed")

    print(f"\n{len(files)} items, {failures} failed")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
