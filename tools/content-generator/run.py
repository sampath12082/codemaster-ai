"""python run.py <worktree> <spec>...

Writes the items, copies them to a staging folder for the validator and runs every snippet, reference solution,
broken and pre-refactor program on each tagged Python version in a throwaway container without network.
"""
import importlib
import importlib.util
import json
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lib  # noqa: E402

VERSIONS = [v for v in ["3.9", "3.10", "3.11", "3.12"]
            if subprocess.run(["docker", "image", "inspect", f"python:{v}-slim"], capture_output=True).returncode == 0]


def main():
    lib.ROOT = os.path.abspath(sys.argv[1])
    scripts = os.path.join(lib.ROOT, "scripts")
    sys.path.insert(0, scripts)
    spec = importlib.util.spec_from_file_location("validate_content", os.path.join(scripts, "validate-content.py"))
    lib.VALIDATOR = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(lib.VALIDATOR)
    lib.SPECS = sys.argv[2:]
    for name in sys.argv[2:]:
        importlib.import_module(name)
    written = lib.write()
    stage = os.path.join(HERE, "stage", lib.SLUG)
    shutil.rmtree(stage, ignore_errors=True)
    os.makedirs(stage)
    checks = []
    for path, item, check in written:
        shutil.copy(path, stage)
        if check:
            checks.append(dict(check, id=item["id"], versions=["3.12"] if lib.EM else item["versions"]))
    print(f"wrote {len(written)} items: {written[0][1]['id']} .. {written[-1][1]['id']}")
    with open(os.path.join(HERE, "checks.json"), "w", encoding="utf-8") as fh:
        json.dump(checks, fh)
    bad = 0
    for version in VERSIONS:
        ran = subprocess.run(["docker", "run", "--rm", "--network", "none", "-v", f"{HERE}:/gen:ro",
                              f"python:{version}-slim", "python", "/gen/check_in_container.py"],
                             capture_output=True, text=True, encoding="utf-8", timeout=900)
        lines = ran.stdout.splitlines()
        if ran.returncode or not lines or lines[-1] != f"CHECKED {version}":
            raise SystemExit(f"check run on {version} failed: {ran.stderr[-1000:]}")
        for line in lines[:-1]:
            bad += 1
            print(line[:300])
    print(f"ran {len(checks)} executable checks, problems: {bad}")


main()
