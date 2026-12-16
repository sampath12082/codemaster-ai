"""Runs inside a python:3.x-slim container. Reads /gen/checks.json and prints one line per problem.

Code items run the way the app grades them: the learner's file is imported once and every test calls it in order,
and values are compared by type-aware equality (a list is not a tuple).
"""
import json
import os
import subprocess
import sys
import tempfile

RUNNER = r'''
import json, sys
def canon(v):
    if v is None or isinstance(v, str): return (type(v).__name__, v)
    if isinstance(v, (int, float)): return ("number", float(v) if isinstance(v, float) else v)
    if isinstance(v, (list, tuple)): return ("list" if isinstance(v, list) else "tuple", [canon(x) for x in v])
    if isinstance(v, (set, frozenset)): return ("set", sorted(repr(canon(x)) for x in v))
    if isinstance(v, dict): return ("dict", sorted(repr((canon(k), canon(x))) for k, x in v.items()))
    return (type(v).__qualname__, repr(v))
spec = json.load(open("tests.json"))
failed = []
try:
    import solution
    entry = getattr(solution, spec["name"])
    for i, (args, expected) in enumerate(spec["tests"]):
        try:
            got = eval("entry(" + args + ")", {"entry": entry})
            if canon(got) != canon(eval(expected)):
                failed.append("test %d: %s -> %r, expected %s" % (i, args[:80], got, expected[:80]))
        except BaseException as e:
            failed.append("test %d: %s raised %s: %s" % (i, args[:80], type(e).__name__, str(e)[:120]))
except BaseException as e:
    failed.append("load failed: %s: %s" % (type(e).__name__, str(e)[:120]))
print("RESULT " + json.dumps(failed))
'''


def run(args, cwd):
    return subprocess.run([sys.executable, *args], cwd=cwd, capture_output=True, text=True, timeout=15)


def tests_failed(code, name, tests):
    with tempfile.TemporaryDirectory() as tmp:
        for fname, text in (("solution.py", code + "\n"), ("runner.py", RUNNER),
                            ("tests.json", json.dumps({"name": name, "tests": tests}))):
            with open(os.path.join(tmp, fname), "w", encoding="utf-8") as fh:
                fh.write(text)
        try:
            ran = run(["runner.py"], tmp)
        except subprocess.TimeoutExpired:
            return ["timed out"]
        line = [x for x in ran.stdout.splitlines() if x.startswith("RESULT ")]
        return json.loads(line[-1][7:]) if line else ["no result: " + ran.stderr[-300:]]


def main():
    checks = json.load(open("/gen/checks.json", encoding="utf-8"))
    for check in checks:
        if "%d.%d" % sys.version_info[:2] not in check["versions"]:
            continue
        tag = "%d.%d %s" % (*sys.version_info[:2], check["id"])
        if "snippet" in check:
            with tempfile.TemporaryDirectory() as tmp:
                with open(os.path.join(tmp, "snippet.py"), "w", encoding="utf-8") as fh:
                    fh.write(check["snippet"] + "\n")
                try:
                    ran = run(["snippet.py"], tmp)
                except subprocess.TimeoutExpired:
                    print("SNIPPET", tag, "timed out")
                    continue
            want = check["expect"]
            if want.endswith(" is raised"):
                name = want[: -len(" is raised")]
                last = (ran.stderr.strip().splitlines() or [""])[-1]
                ok = ran.returncode != 0 and last.split(":")[0].split(".")[-1] == name
                got = last
            else:
                got = " / ".join(ran.stdout.strip().splitlines()) or "Nothing"
                ok = ran.returncode == 0 and got == want
                got = got if ran.returncode == 0 else (ran.stderr.strip().splitlines() or [""])[-1]
            if not ok:
                print("SNIPPET", tag, "expected %r got %r" % (want, got))
            continue
        for problem in tests_failed(check["solution"], check["name"], check["tests"]):
            print("SOLUTION", tag, problem)
        shown = check.get("shown")
        if shown and check["kind"] in ("DEBUGGING", "REFACTORING"):
            failed = tests_failed(shown, check["name"], check["tests"])
            if check["kind"] == "DEBUGGING" and not failed:
                print("SHOWN", tag, "the broken code already passes")
            if check["kind"] == "REFACTORING" and failed:
                print("SHOWN", tag, "the code to refactor fails:", failed[0])
    print("CHECKED", "%d.%d" % sys.version_info[:2])


main()
