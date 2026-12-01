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
