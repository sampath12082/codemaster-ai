# Content generator

Writes batches of question YAML into `content/<technology>/` from small Python spec files, and checks them before
they are committed. It is used for Python and Engineering management content.

## Run

From this folder:

```bash
TECH=ENGINEERING_MANAGEMENT PY_START=<next free number> PYTHONPATH=. python run.py <repo root> <spec module>...
python leaks.py <repo root>/content/engineering-management
python <repo root>/scripts/validate-content.py <repo root>/content/engineering-management
```

- `TECH` is `PYTHON` (default) or `ENGINEERING_MANAGEMENT`. A new technology needs its slug and prefix added in `lib.py`.
- `PY_START` is the lowest id number to use. The generator also skips past the highest one already in the folder.
- Each concept must get exactly one item of each of the 14 types. Set `PRACTICE=1` for an extra round with any mix.
- Code items run in `python:3.x-slim` containers without network, so Docker must be running.

## Spec file

Concept ids come from `coverage/<technology>.yml`. Add the concept there first.

```python
from lib import Batch

b = Batch("delegation", "delegation ownership trust", "https://leaddev.com/")
b.mcq("Title", "Objective.", "Question?", ["correct option", "wrong", "wrong", "wrong"], "Why it is correct.")
b.multi("Title", "Objective.", "Question?", ["right", "right"], ["wrong", "wrong"], "Why.")
b.scenario("Title", "Objective.", "Situation and question?", "Model answer for the reviewer.")
b.code("Title", "Objective.", "Task.", "def f(x)", [("1", "2"), ("2", "3"), ("7", "8")], "def f(x):\n    return x + 1")
```

Other methods: `tf`, `fill`, `out`, `complete`, `debug`, `refactor`, `design`, `diagnose`, `review`, `case`.
Write quiz options with the correct ones first; the generator shuffles them.

## Rules that are easy to break

- A code item needs a hidden test (third or later) whose arguments appear nowhere in the statement or first example.
- A fill-in-the-blank answer must not appear in that item's title, statement, objective, skills, links or concept id.
- Do not use `assessment`, `probes` or other private field names as a skill: `AssessmentApiTest` rejects them.
- Titles must be unique within a technology folder.
