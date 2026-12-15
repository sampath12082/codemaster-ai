#!/usr/bin/env python3
"""
Builds the learner-facing tracks from the concept maps and the concept tags on the content items.

A track is one subtopic of a concept map ("Java: Garbage collection", "AWS: Queues"). Its questions are the
PUBLISHED items whose `concepts:` tags point at a leaf of that subtopic, easiest first and then by id. A subtopic
with fewer than MIN_QUESTIONS questions is not a track. A question can sit in more than one track.

The result is committed as services/web/src/tracks.generated.json and loaded by the web app on demand.
    python scripts/generate-tracks.py          write the file
    python scripts/generate-tracks.py --check  exit 1 when the committed file is out of date
A unit test (scripts/test_generate_tracks.py) runs the check, so a content change that moves a question between
tracks fails CI until the file is regenerated.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coverage_model as cm  # noqa: E402

OUTPUT = cm.REPO_ROOT / "services" / "web" / "src" / "tracks.generated.json"
MIN_QUESTIONS = 3

TECH_ORDER = ["JAVA", "SPRING_BOOT", "AWS", "DISTRIBUTED_SYSTEMS", "SOLUTION_ARCHITECTURE", "SQL_SERVER", "PYTHON", "ENGINEERING_MANAGEMENT"]
TECH_LABEL = {
    "JAVA": "Java",
    "SPRING_BOOT": "Spring Boot",
    "AWS": "AWS",
    "DISTRIBUTED_SYSTEMS": "Distributed systems",
    "SOLUTION_ARCHITECTURE": "Solution architecture",
    "SQL_SERVER": "SQL Server",
    "PYTHON": "Python",
    "ENGINEERING_MANAGEMENT": "Engineering management",
}
# A subtopic name that is unclear without its area gets a clearer track title.
TITLE_OVERRIDES = {"java-collectors": "Java: Garbage collectors", "java-stream-collectors": "Java: Stream collectors"}
# Two subtopics are both called "Collectors" (garbage collectors under the JVM, stream collectors under Core Language).
# The garbage collector track keeps its original id; the other one is renamed so that track ids stay unique.
TRACK_ID_OVERRIDES = {("Core Language", "Collectors"): "java-stream-collectors"}
DIFFICULTY_RANK = {"EASY": 0, "MEDIUM": 1, "HARD": 2}


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def load_published(content_dir: Path) -> list[dict]:
    items = []
    for path in sorted(content_dir.glob("*/*.yml")):
        item = yaml.safe_load(path.read_text(encoding="utf-8"))
        if isinstance(item, dict) and item.get("status") == "PUBLISHED" and item.get("id"):
            items.append(item)
    return items


def build(content_dir: Path = cm.CONTENT_DIR, coverage_dir: Path = cm.COVERAGE_DIR) -> dict:
    maps, errors = cm.load_maps(coverage_dir)
    if errors:
        raise SystemExit("concept maps are invalid:\n" + "\n".join(errors))
    items = load_published(content_dir)
    tracks = []
    for tech in TECH_ORDER:
        tech_map = maps[tech]
        # (domain, subtopic) in map order, so tracks follow the order of the map.
        groups: dict[tuple[str, str], list[dict]] = {}
        for leaf in tech_map.leaves.values():
            groups.setdefault((leaf.domain, leaf.subtopic), [])
        for item in items:
            if item.get("technology") != tech:
                continue
            seen = set()
            for tag in item.get("concepts") or []:
                leaf = tech_map.leaves.get(tag)
                if leaf is None:
                    continue
                key = (leaf.domain, leaf.subtopic)
                if key not in seen:
                    seen.add(key)
                    groups[key].append(item)
        for (domain, subtopic), members in groups.items():
            if len(members) < MIN_QUESTIONS:
                continue
            members.sort(key=lambda i: (DIFFICULTY_RANK.get(i.get("difficulty"), 3), i["id"]))
            track_id = TRACK_ID_OVERRIDES.get((domain, subtopic), f"{slug(tech)}-{slug(subtopic)}")
            tracks.append({
                "id": track_id,
                "technology": tech,
                "title": TITLE_OVERRIDES.get(track_id, f"{TECH_LABEL[tech]}: {subtopic}"),
                "area": domain,
                "questions": [i["id"] for i in members],
            })
    ids = [t["id"] for t in tracks]
    dupes = sorted({i for i in ids if ids.count(i) > 1})
    if dupes:
        raise SystemExit(f"track ids are not unique: {dupes}")
    return {"tracks": tracks}


def render(data: dict) -> str:
    """One track per line keeps diffs small."""
    lines = [json.dumps(t, ensure_ascii=False, separators=(",", ":")) for t in data["tracks"]]
    return '{"tracks":[\n' + ",\n".join(lines) + "\n]}\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="fail when the committed file is out of date")
    args = parser.parse_args()
    text = render(build())
    if args.check:
        current = OUTPUT.read_text(encoding="utf-8") if OUTPUT.exists() else ""
        if current.replace("\r\n", "\n") != text:
            print(f"{OUTPUT} is out of date. Run: python scripts/generate-tracks.py", file=sys.stderr)
            return 1
        return 0
    OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote {OUTPUT} ({len(json.loads(text)['tracks'])} tracks)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
