"""Tests for scripts/generate-tracks.py. Run: python -m unittest discover -s scripts -p "test_*.py"."""

from __future__ import annotations

import importlib.util
import json
import sys
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))

spec = importlib.util.spec_from_file_location("generate_tracks", SCRIPTS / "generate-tracks.py")
gen = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gen)


class GenerateTracksTest(unittest.TestCase):
    def test_committed_file_is_in_sync_with_content_and_maps(self):
        current = gen.OUTPUT.read_text(encoding="utf-8").replace("\r\n", "\n")
        self.assertEqual(
            current, gen.render(gen.build()),
            "tracks.generated.json is out of date. Run: python scripts/generate-tracks.py",
        )

    def test_tracks_are_well_formed(self):
        tracks = json.loads(gen.OUTPUT.read_text(encoding="utf-8"))["tracks"]
        self.assertGreater(len(tracks), 10)
        ids = [t["id"] for t in tracks]
        self.assertEqual(len(ids), len(set(ids)))
        for track in tracks:
            self.assertGreaterEqual(len(track["questions"]), gen.MIN_QUESTIONS, track["id"])
            self.assertEqual(len(track["questions"]), len(set(track["questions"])), track["id"])


if __name__ == "__main__":
    unittest.main()
