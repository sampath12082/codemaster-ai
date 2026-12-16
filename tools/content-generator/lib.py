"""Content generator, see README.md. Usage: python run.py <repo root> <spec module>...

A spec module creates Batch objects and adds items. Quiz options are written with the correct one(s) first and
shuffled here, because the app shows options in file order.
"""
import ast
import os
import random
import re
import textwrap

import yaml

ROOT = None  # set by run.py
VALIDATOR = None  # scripts/validate-content.py, set by run.py
ITEMS = []  # (item dict, check info) in the order added
NO_HIDDEN = []  # titles of code items that cannot have a hidden test
SPECS = []  # spec module names of this run, set by run.py
TECH = os.environ.get("TECH", "PYTHON")
EM = TECH == "ENGINEERING_MANAGEMENT"
SLUG = "engineering-management" if EM else "python"
PREFIX = "em" if EM else "python"
DOCS = "" if EM else "https://docs.python.org/3/"
FIRST_ID = int(os.environ.get("PY_START", "1000"))


def _str(dumper, s):
    return dumper.represent_scalar("tag:yaml.org,2002:str", s, style="|" if "\n" in s else None)


yaml.add_representer(str, _str)

FIELDS = ["id", "technology", "versions", "type", "difficulty", "level", "title", "skills", "objectives",
          "signature", "statement", "constraints", "examples", "reference_links", "concepts", "quiz", "tests",
          "reference_solution", "grader", "status"]
DIFF = {"L1": "EASY", "L2": "EASY", "L3": "MEDIUM"}
LEVEL = {"TRUE_FALSE": "L1", "MCQ": "L2", "FILL_BLANK": "L2", "MULTI_SELECT": "L3", "CODE_COMPLETION": "L3",
         "OUTPUT_PREDICTION": "L4", "DEBUGGING": "L4", "CODING_CHALLENGE": "L5", "REFACTORING": "L5",
         "SCENARIO_INTERVIEW": "L5", "DESIGN_DECISION": "L6", "PRODUCTION_DIAGNOSIS": "L7",
         "ARCHITECTURE_REVIEW": "L7", "CASE_STUDY": "L8"}


def clean(text):
    return "\n".join(line.rstrip() for line in textwrap.dedent(text).strip("\n").split("\n"))


def concept_versions():
    with open(os.path.join(ROOT, "coverage", SLUG + ".yml"), encoding="utf-8") as fh:
        data = yaml.safe_load(fh)
    return {c["id"]: c["versions"] for d in data["domains"] for t in d["topics"]
            for s in t["subtopics"] for c in s["concepts"]}


class Batch:
    def __init__(self, concept, skills, links):
        self.concept = TECH + "." + concept
        self.versions = concept_versions()[self.concept]
        self.skills = skills.split()
        self.links = [DOCS + link for link in links.split()]

    def _add(self, kind, title, obj, stmt, extra, check=None):
        level = LEVEL[kind]
        item = {"technology": TECH, "versions": list(self.versions), "type": kind,
                "difficulty": DIFF.get(level, "HARD"), "level": level, "title": title, "skills": self.skills,
                "objectives": [obj], "statement": clean(stmt), "reference_links": self.links,
                "concepts": [self.concept], "status": "PUBLISHED"}
        item.update(extra)
        ITEMS.append((item, check or {}))

    def _quiz(self, kind, title, obj, stmt, quiz, why, check=None):
        quiz = dict(quiz, explanation=why)
        self._add(kind, title, obj, stmt, {"quiz": quiz, "grader": "quiz"}, check)

    # ---- quiz types ----
    def tf(self, title, obj, stmt, answer, why):
        self._quiz("TRUE_FALSE", title, obj, "True or false: " + stmt, {"answer": answer}, why)

    def mcq(self, title, obj, stmt, options, why):
        """options[0] is the correct one."""
        self._quiz("MCQ", title, obj, stmt, {"options": options, "answer": 0}, why)

    def multi(self, title, obj, stmt, right, wrong, why):
        self._quiz("MULTI_SELECT", title, obj, stmt + " Select all that apply.",
                   {"options": right + wrong, "answer": list(range(len(right)))}, why)

    def fill(self, title, obj, stmt, answers, why, skills=None, links=None):
        """skills and links replace the batch's ones when those would give the answer away."""
        self._quiz("FILL_BLANK", title, obj, stmt, {"accepted_answers": answers}, why)
        if skills:
            ITEMS[-1][0]["skills"] = skills.split()
        if links:
            ITEMS[-1][0]["reference_links"] = [DOCS + link for link in links.split()]

    def out(self, title, obj, snippet, options, why):
        """options[0] is the correct one: the printed lines joined with ' / ', or '<Name> is raised'."""
        snippet = clean(snippet)
        stmt = "What does this code print?"
        if " / " in options[0]:
            stmt += " A slash separates lines of output."
        self._quiz("OUTPUT_PREDICTION", title, obj, stmt, {"snippet": snippet, "options": options, "answer": 0},
                   why, {"snippet": snippet, "expect": options[0]})

    # ---- graded by running unit tests ----
    def _code(self, kind, title, obj, stmt, signature, tests, solution, shown=None, lead=None):
        """tests: list of (args source, expected source). shown: code printed in the statement."""
        solution = clean(solution) + "\n"
        name = re.search(r"(\w+)\s*\(", signature).group(1)
        stmt = clean(stmt)
        if shown is not None:
            shown = clean(shown)
            stmt += "\n\n" + lead + "\n\n```python\n" + shown + "\n```"
        for a, e in tests:
            ast.parse(f"f({a})")
            ast.literal_eval(e)  # the app evaluates expected values without the learner's code
        examples = [{"input": f"{name}({tests[0][0]})", "output": tests[0][1]}]
        visible = stmt + " " + f"{examples[0]['input']} {examples[0]['output']}"
        cases, hidden = [], 0
        for i, (a, e) in enumerate(tests):
            hide = i >= 2 and a != "" and a not in visible
            hidden += hide
            cases.append({"args": a, "expected": e, "hidden": hide})
        if not hidden:
            NO_HIDDEN.append(title)
        self._add(kind, title, obj, stmt,
                  {"signature": signature, "examples": examples,
                   "constraints": ["Use only the Python standard library.",
                                   "Keep the function name and parameters as given."],
                   "tests": cases, "reference_solution": solution, "grader": "python-unittest"},
                  {"kind": kind, "name": name, "solution": solution, "shown": shown, "tests": tests})

    def complete(self, title, obj, stmt, signature, tests, solution, template):
        self._code("CODE_COMPLETION", title, obj, stmt, signature, tests, solution, template,
                   "Complete the code by replacing each `____`:")

    def debug(self, title, obj, stmt, signature, tests, solution, broken):
        self._code("DEBUGGING", title, obj, stmt, signature, tests, solution, broken, "Fix this code:")

    def refactor(self, title, obj, stmt, signature, tests, solution, before):
        self._code("REFACTORING", title, obj, stmt, signature, tests, solution, before,
                   "Refactor this code without changing what it returns:")

    def code(self, title, obj, stmt, signature, tests, solution):
        self._code("CODING_CHALLENGE", title, obj, stmt, signature, tests, solution)

    # ---- written answers ----
    def man(self, kind, title, obj, stmt, model, good="A reasoned answer with the decision, the evidence, "
            "the risks and how success is checked"):
        self._add(kind, title, obj, stmt,
                  {"examples": [{"input": "Scenario: " + title, "output": good}],
                   "reference_solution": "Model answer (for the reviewer, not shown to learners):\n"
                                         + clean(model) + "\n",
                   "grader": "manual-review"})

    def scenario(self, *a):
        self.man("SCENARIO_INTERVIEW", *a)

    def design(self, *a):
        self.man("DESIGN_DECISION", *a)

    def diagnose(self, *a):
        self.man("PRODUCTION_DIAGNOSIS", *a)

    def review(self, *a):
        self.man("ARCHITECTURE_REVIEW", *a)

    def case(self, *a):
        self.man("CASE_STUDY", *a)


def write():
    """Assigns ids, shuffles options, checks blanks and writes the files. Returns [(path, item, check)]."""
    out_dir = os.path.join(ROOT, "content", SLUG)
    # Keyed by worktree and spec names, so generating another batch never removes this one's files.
    manifest = os.path.join(os.path.dirname(os.path.abspath(__file__)), "written-" +
                            re.sub(r"\W+", "_", os.path.abspath(ROOT) + "-" + "-".join(SPECS)) + ".txt")
    if os.path.exists(manifest):  # files from the previous run of this generator are replaced, not compared with
        with open(manifest, encoding="utf-8") as fh:
            for name in fh.read().split():
                if os.path.exists(os.path.join(out_dir, name)):
                    os.remove(os.path.join(out_dir, name))
    os.makedirs(out_dir, exist_ok=True)
    existing = [f for f in os.listdir(out_dir) if f.startswith(PREFIX + "-")]
    n = max([FIRST_ID] + [1 + int(f.split("-")[1]) for f in existing])
    titles = {}
    for f in existing:
        with open(os.path.join(out_dir, f), encoding="utf-8") as fh:
            titles[yaml.safe_load(fh)["title"].lower()] = f
    written, per_concept = [], {}
    problems = [f"{title}: no hidden test is possible" for title in NO_HIDDEN]
    for item, check in ITEMS:
        if item["title"].lower() in titles:
            problems.append(f"duplicate title {item['title']!r} ({titles[item['title'].lower()]})")
        titles[item["title"].lower()] = item["concepts"][0]
        per_concept.setdefault(item["concepts"][0], []).append(item["type"])
        slug = re.sub(r"[^a-z0-9]+", "-", item["title"].lower()).strip("-")[:60].strip("-")
        item["id"] = f"{PREFIX}-{n}-{slug}"
        n += 1
        quiz = item.get("quiz")
        if quiz and "options" in quiz:
            perm = list(range(len(quiz["options"])))
            random.Random(item["id"]).shuffle(perm)
            answer = quiz["answer"]
            item["quiz"] = dict(quiz, options=[quiz["options"][i] for i in perm],
                                answer=sorted(perm.index(i) for i in answer) if isinstance(answer, list)
                                else perm.index(answer))
        if item["type"] == "FILL_BLANK":
            seen = " ".join(str(item.get(k, "")) for k in
                            ("id", "title", "statement", "skills", "objectives", "reference_links")).lower()
            for a in item["quiz"]["accepted_answers"]:
                if re.search(r"(?<![a-z0-9_])" + re.escape(a.lower()) + r"(?![a-z0-9_])",
                             seen.replace("-", " ") if a.isalnum() else seen):
                    problems.append(f"{item['id']}: blank answer {a!r} is visible")
        ordered = {k: item[k] for k in FIELDS if k in item}
        written.append((os.path.join(out_dir, item["id"] + ".yml"), ordered, check))
    for concept, types in per_concept.items():
        if sorted(types) != sorted(LEVEL) and not os.environ.get("PRACTICE"):
            missing, extra = set(LEVEL) - set(types), [t for t in set(types) if types.count(t) > 1]
            problems.append(f"{concept}: missing {sorted(missing)}, repeated {sorted(extra)}")
    for _, item, _ in written:
        problems += [f"{item['id']}: {e}" for e in
                     VALIDATOR.schema_errors(item) or VALIDATOR.hidden_leak_errors(item)]
    if problems:
        raise SystemExit("\n".join(problems))
    for path, item, _ in written:
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            yaml.dump(item, fh, sort_keys=False, allow_unicode=True, width=10000)
    with open(manifest, "w", encoding="utf-8") as fh:
        fh.write("\n".join(os.path.basename(p) for p, _, _ in written))
    return written
