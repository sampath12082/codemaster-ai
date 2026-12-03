# Content

Questions, lessons and version data, authored as YAML and loaded by the seed job.
Content is versioned in git. Every item is validated before it can be published.

## Layout

```
content/
  java/            Java Fundamentals (one YAML file per question)
  spring-boot/     Spring Boot challenges
  versions/        Version roadmap data (later)
```

## Question schema

| Field | Required | Notes |
|---|---|---|
| `id` | yes | Unique, for example `java-004-two-sum` |
| `technology` | yes | `JAVA`, `SPRING_BOOT`, `SQL_SERVER`, `PYTHON` |
| `versions` | yes | Versions the item is valid for, for example `["17", "21"]` |
| `type` | yes | `CODING`, `SPRING_CHALLENGE`, `SQL_EXERCISE`, `LAB`, and so on |
| `difficulty` | yes | `EASY`, `MEDIUM`, `HARD` |
| `title` | yes | Display title |
| `skills` | yes | Skill tags used by progress tracking |
| `objectives` | yes | What the learner should take away |
| `level` | no | Explicit level `L1` to `L8` (Beginner, Basic, Intermediate, Advanced, Senior Engineer, Lead Engineer, Architect, Engineering Manager). Must agree with `difficulty`: L1 and L2 are EASY, L3 is MEDIUM, L4 to L8 are HARD. Without it the report maps EASY to L2, MEDIUM to L3 and HARD to L4. |
| `concepts` | no | Concept ids from `coverage/` that the item exercises. See Concept tags below. |
| `statement` | yes | Problem text. Must not include hidden test values. |
| `signature` | Java | Method the learner must implement |
| `constraints` | no | List of strings |
| `examples` | yes | Shown to learners: `input`, `output`, `explanation` |
| `hints` | no | Released one at a time |
| `reference_links` | no | Official documentation URLs |
| `tests` | yes | Hidden tests are not shown to learners |
| `reference_solution` | yes | Must pass every test |
| `grader` | yes | Which grader runs the tests (`java-driver`, `spring-mockmvc`, ...) |
| `status` | yes | `PUBLISHED` or `RETIRED`. New items are `PUBLISHED`; run the validator before merging. |

### Java tests

Each test is an `args` string (Java expressions, comma separated) and an `expected` Java expression.
Comparison uses `Objects.deepEquals`, so arrays and lists compare by content.

## Validation

`scripts/validate-content.py` checks the schema, version tags and difficulty values. For `python-unittest` items it writes the reference solution and generated unittest cases to a temporary directory and runs them with the local Python. For `java-driver` items it also compiles the reference solution with `javac`, runs every test, and fails the item if any test fails. Items with a grader that is not implemented yet are reported as `SKIPPED`, never as passed.

### Manual-review items (AWS and Engineering Management)

These topics cannot be run in a sandbox. Their items use `grader: manual-review`, have no `tests`, and keep a model answer in `reference_solution` for the reviewer. The validator checks the schema, then reports SKIP with "schema checked, manual review pending, nothing was executed". Nothing checks the model answer automatically, so read it before merging.

Technologies `AWS` and `ENGINEERING_MANAGEMENT` use the version `CURRENT`.
### Spring security tests

`spring-mockmvc-security` items can send `basic_auth: "user:password"`, `bearer_subject: "<subject>"` (the harness mints an HS256 token signed with the shared test secret), or `bearer_token: "<raw token>"` for a token that should be rejected.

### Question formats and levels

The `type` field names the Level 2 format the coverage report counts. Quiz types (`MCQ`, `MULTI_SELECT`, `TRUE_FALSE`, `FILL_BLANK`,
`OUTPUT_PREDICTION`) use `grader: quiz`. Code formats (`CODE_COMPLETION`, `DEBUGGING`, `REFACTORING`, `CODING_CHALLENGE`) use
`grader: java-driver` for Java: the learner submits the whole solution (including any classes the statement gives) and the validator runs it. The
written formats (`SCENARIO_INTERVIEW`, `DESIGN_DECISION`, `PRODUCTION_DIAGNOSIS`, `ARCHITECTURE_REVIEW`, `CASE_STUDY`) use `grader: manual-review` with a
model answer. The type is a label: only review checks that an item really is a debugging or refactoring exercise.

Rules learned while authoring:
- A hidden test argument must not appear as a word in the statement. Show a value in a visible test (`hidden: false`) or pick another value.
- A fill-in-the-blank answer must not appear in the statement or in the item id.
- The app's code runner grades only `JAVA` and `PYTHON` items (`AttemptService.target`). Items of any other technology (for example `DISTRIBUTED_SYSTEMS`) must use `quiz` or `manual-review`, even when the format is code completion or debugging; put the code in the statement and the model answer.
- `reference_solution` of a java-driver item is placed inside `public class Solution { ... }`, so nested types can be declared in it.
- Tag a concept with versions it applies to: items about `JAVA.private-interface-methods` list only 11, 17 and 21.
- Items for a leaf should differ in scenario. Do not copy a scenario between levels.

Focus areas that must reach 95% are listed in `coverage/focus.yml` and reported in `docs/COVERAGE_REPORT.md`.

### Concept tags

`concepts` is optional. It lists the leaf ids of the concept maps in `coverage/` (`java.yml`, `spring-boot.yml`, `aws.yml`) that the item really exercises. Tag only what the item tests; do not tag for coverage.

- Each id must be a leaf of the item's technology. Parent nodes that have micro-concepts are rejected, with their children listed.
- Every version the item lists must apply to every tagged concept.
- Items without `concepts` are allowed. `scripts/coverage-report.py` counts them as untagged and leaves them out of every coverage metric.

The validator checks the tags. The coverage report is in `docs/COVERAGE_REPORT.md`; regenerate it with `python scripts/coverage-report.py`.
