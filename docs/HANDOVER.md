# CodeMaster AI: handover for continued development

Read this first. It covers what exists, how to run it on Windows, the content rules, and what is left to do.

## 1. What the project is

A HackerRank-style practice platform for senior Java and Spring Boot engineers.

- Backend: `services/core-api` (Java 21, Spring Boot 3.5, Spring Security JWT, Spring Data JPA, Hibernate 6.6, Flyway, SQL Server 2022 in Docker). Code grading runs in Docker with no network.
- Front end: `services/web` (React 18, Vite 5, TypeScript strict). Routes use hash URLs (`#/library`, `#/q/<id>`, `#/interview`).
- Content: YAML files in `content/<topic>/`, validated by `scripts/validate-content.py`.
- Graders: `java-driver` (compiles and runs Java against hidden tests), `python-unittest`, `spring-mockmvc` and `spring-mockmvc-security` (MockMvc checks; the app grades them in Docker, see section 9, and the validator runs them from `tools/spring-grader` and `tools/spring-grader-security`), `sql-server-docker` (runs the query in a throwaway SQL Server 2022 container).

## 2. Branches and PR state (as of 2026-12-01)

Merged to `main`: #22 (Java 020-030), #23 (React app), #24 (Spring 011-013), #25 (Java 031-039), #26 (Java 040-045), #27 (Spring 014-016), #28 (Java 046-051), #29 (Java 052-057), #30 (Spring 017-019).

Also merged: #31 to #36. #36 fixed Java grading (common imports, method-only submissions).

Open when this was written: #37 (light theme and dark mode switch), #38 (Java 070-077).

Check current state with `gh api repos/sampath12082/codemaster-ai/pulls`.

## 3. Run it locally (Windows PowerShell)

Backend:
```powershell
cd C:\Users\sampa\codemaster-ai\services\core-api
.\start-local.ps1
```
This loads `MSSQL_SA_PASSWORD` and `JWT_SECRET` from `.env`, starts Docker (SQL Server, db-init, mailpit), and runs Spring Boot on port 8081. All content is PUBLISHED, so the `CODEMASTER_CONTENT_INCLUDEDRAFTS` setting in the local script has no effect.

If port 8081 is busy:
```powershell
$p = (Get-NetTCPConnection -LocalPort 8081 -State Listen).OwningProcess
Stop-Process -Id $p -Force
```

Front end:
```powershell
cd C:\Users\sampa\codemaster-ai\services\web
npm install
npm run build
npm run preview -- --host --port 5173
```

Public URL (Cloudflare Tunnel, runs on the owner's PC):
```powershell
cd C:\Users\sampa\codemaster-ai\services\core-api
.\publish-codemaster.ps1
```
The script is local to the PC (not in git). It creates the tunnel `codemaster`, routes `codemaster.chaitrasmicrogreens.com` to `http://localhost:5173`, and runs it. The tunnel is up only while this window and both servers are running.

To start everything that is not already running (backend, preview, tunnel), and to do that at every sign-in to Windows:
```powershell
powershell -ExecutionPolicy Bypass -File C:\Users\sampa\codemaster-ai\scripts\start-on-logon.ps1          # now
powershell -ExecutionPolicy Bypass -File C:\Users\sampa\codemaster-ai\scripts\start-on-logon.ps1 -Install # at sign-in
```
It adds `CodeMaster.cmd` to the account's Startup folder (`-Uninstall` removes it) and logs to `%TEMP%\codemaster-logs`. The site comes back after someone signs in, not while the PC sits at the lock screen after a reboot.

Known harmless log line: `HHH90006001: Encountered incubating setting [hibernate.type.preferred_instant_jdbc_type]`. Schema validation passes with it.

Spring grading needs two offline images, built once per grading host: `powershell -ExecutionPolicy Bypass -File tools\spring-runner\build-images.ps1 -Mvn C:\Users\sampa\.m2\wrapper\dists\apache-maven-3.9.16\56ba1f9f\bin\mvn.cmd`. PowerShell cannot run the extensionless `mvn` script, so pass `mvn.cmd`; omit `-Mvn` if `mvn` is on PATH. Without them, Spring submissions return "the grader is not available". See section 9.

## 4. Security and exposure (owner has accepted the risks)

- Every content item is public. The owner chose to publish new items directly, without a draft stage.
- Registration is open on the public URL.
- Never commit `.env`, `JWT_SECRET`, `MSSQL_SA_PASSWORD`, or `~/.cloudflared/*.json`.
- Public hosting runs on the owner's PC. The owner decided to keep it there because it costs nothing.

## 5. Adding content (the main workload)

Target: thousands of questions for Java and Spring Boot, across versions, from basic to advanced.

Every item is one YAML file, for example `content/java/java-070-name.yml`. Required fields:
`id, technology, versions, type, difficulty, title, skills, objectives, signature, statement, constraints, examples, hints, reference_links, tests, reference_solution, grader, status`.

Rules that the validator enforces:
- `versions` must be allowed for the technology:
  - JAVA: 8, 11, 17, 21
  - SPRING_BOOT: 2.5, 2.7, 3.0, 3.2, 3.5
- `status` is PUBLISHED or RETIRED. New items are PUBLISHED, so merging an item makes it live after the next restart.
- Hidden test arguments must not appear in `statement`, or in any example's `input` or `output`. This includes digits. Example: if a hidden test uses `2`, the statement must not contain `2`, and a hidden argument `1` must not appear inside a visible example's text. The check is a plain substring test on the argument text, quotes included.
- Java items (`java-driver`): the reference solution is the method body inside `public class Solution`, and tests call the method with `args`. The comparison is `Objects.deepEquals`, and the expected value is a Java expression.
  - Use `L` for long results (`55L`), or the comparison fails because `Integer` does not equal `Long`.
  - Arrays and lists compare by content (`new int[] {1,2}`, `List.of(1,2)`).
- Spring items (`spring-mockmvc`): the reference solution is a full Java file with `package com.codemaster.<area>;`. Tests are `{method, path, body, expect_status, expect_json, hidden}`. Keep the packages separate per item. The MockMvc grader targets Spring Boot 3.5 with `jakarta.*` imports. Spring Boot 2.x items need `javax.*` and a different harness; none exist yet.

Time limits (optional field `time_limit_minutes`):
- A whole number from 1 to 180 that overrides the default time limit for this question. The validator and the catalog both reject anything else (a string, a fraction, a boolean, or a number outside the range).
- Leave it out for almost every item. The default is set in `services/core-api/.../catalog/TimeLimits.java`, and the backend exposes the effective value as `timeLimitMinutes` on each question.
- Defaults (minutes): Java, Python and SQL Server items: Easy 10, Medium 20, Hard 35. Spring Boot items: Easy 15, Medium 30, Hard 45. Written-answer items (`grader: manual-review`): 15 whatever the level. Other technologies use the Java column.
- Quiz items (grader `quiz`, see below): 2 minutes, or 3 for `OUTPUT_PREDICTION`, whatever the level. The override still applies.
- Do not add the field to existing content files just to set a value. Add it only when an item really needs a different limit.

Quiz items (`grader: quiz`), auto-graded on the server with no containers:
- `type` is one of `MCQ` (one correct option), `MULTI_SELECT` (all or nothing), `TRUE_FALSE`, `FILL_BLANK` (one blank written `____`), `OUTPUT_PREDICTION` (a `snippet` and the printed output as options). `technology`, `versions`, `difficulty`, `title`, `skills`, `objectives`, `statement`, `status` and a `quiz:` block are required. `examples`, `tests`, `reference_solution` and `signature` are not used.
- `quiz:` holds `options` (3 to 6, unique after trimming and case folding), `answer` (an index, a list of indexes with at least 2 correct and 1 wrong, or a boolean), `accepted_answers` (FILL_BLANK: normalised the same way, no answer may appear in the statement or the item id), an optional `snippet`, and a required `explanation`. Unknown keys are rejected.
- Matching: MCQ and output prediction need the exact index. Multi-select needs the exact set. Fill in the blank trims, collapses runs of whitespace and lower-cases with Locale.ROOT, then compares with each accepted answer. Nothing else changes.
- The answer key and explanation never leave the server before a submission. The learner view has only `options` and `snippet`. The submission result adds `correct`, `correctAnswers` and `explanation`.
- In the interview, quiz answers are graded at the end, and the explanation appears only in the summary.
- Written answers (`grader: manual-review`) get a save-then-reveal flow: the learner saves an answer, then sees the model answer and records a self-assessment. The interview saves written answers at the end, shows the model answer in the summary, and leaves them out of the percentage.
- Reference solutions: `GET /api/v1/questions/{id}/reference-solution` returns `{ language, code }` for Java, Spring Boot and Python coding items. It is refused with 403 `SOLUTION_LOCKED` until the learner has a `SUBMISSION_PASSED` event for that question (failed or sample-only does not count), and 404 `NO_REFERENCE_SOLUTION` for quiz, written and SQL items. The page shows it collapsed after a pass, and the report does the same for passed coding questions. Hidden tests are never returned. Known content issue: the reference solutions of `java-035-parse-command`, `java-087-lexicographic-topological-order` and `java-114-pipeline-root-cause` quote a hidden test value literally; `ReferenceSolutionServiceTest.KNOWN_QUOTES` lists them until the items are reworded.

Validate (needs PyYAML: `python -m pip install pyyaml`; Spring items also need `mvn` on PATH):
```powershell
python scripts\validate-content.py
```
It takes several minutes with the Spring items. Run it in the background or accept the wait. Exit code 1 means a failure. Items with `sql-server-docker` run in a throwaway SQL Server container, so they need Docker and the `mcr.microsoft.com/mssql/server:2022-latest` image (about 7 s each).

Batch workflow that has been used so far:
1. `git checkout main; git pull; git checkout -b content/<topic>-batch-N`
2. Write 6 to 11 items.
3. Run the validator. Fix failures by correcting the expectation or the statement, not by weakening a test.
4. Commit with the trailers below, push, and open a PR against `main`.

## 6. Conventions

- Commit messages end with:
  ```
  Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_018Cm17LBu3xT52JUxL2mDQi
  ```
- PR bodies end with `🤖 Generated with [Claude Code](https://claude.com/claude-code)` and the session link.
- Open PRs with `gh api repos/sampath12082/codemaster-ai/pulls -f title=... -f head=... -f base=main -F body=@file`. GraphQL-based `gh pr create` failed in the earlier Claude Code session.
- Feature branches come from `main`. Do not force-push shared branches.
- Ask before making the repo public.

## 7. Pending work, in priority order

1. Content volume. The validator reports 88 items with #34 applied. Keep adding Java and Spring batches. Cover more versions: Java 8 APIs, Java 17 records and sealed types, Java 21 virtual threads and pattern matching for switch.
2. Spring Boot 2.x items (tags 2.5 and 2.7). These need a separate `javax` grader or a grader variant. Decide the harness first.
3. SQL Server grader (`sql-server-docker`): done. Each run starts SQL Server Express in its own container (no network, 2 GB, at most 2 at once), loads the item's `setup`, and runs the learner's query as a login that owns only that database. The container script is `services/core-api/src/main/resources/sql/run.sh`, shared with the validator. The grading host needs the SQL Server image (`docker pull mcr.microsoft.com/mssql/server:2022-latest`). Items have one data set, so a learner could return the expected rows literally: hidden tests with different data are not supported yet.
4. Backend: per-test results on submission. The API returns only `passed` and `failed` counts. Add a per-case result list to `SubmissionResult`, then show it in the React problem page.
5. React app end-to-end: done. Run `npm run test:react` from `e2e/` (32 Playwright tests: sign-in, theme switch, library filters and cards, problem submit, interview timer). The run starts its own SQL Server (compose project `cme2e`, port 14334), the core-api on port 8095 with the Docker runner, and the web build on port 5183, then removes its containers and volume. It needs Docker, JDK 21, Maven (set `MVN` if `mvn` is not on PATH), and the Playwright Chromium. It refuses ports 8081, 5173 and 1433. The old `e2e/` suite (`npm test`) still targets 8081 and does not include the React tests.
6. Publishing: pull `main`, restart the backend and rebuild the web app, then run the tunnel steps from section 3.

## 9. Spring grading in the app

Spring submissions are a full Java file. The app compiles it and runs the item's MockMvc checks in a container, then compares the results on the server. Expected values never reach the container.

How it works:
- `catalog/QuestionCatalog` reads each `spring-mockmvc*` item's tests into `HttpCheck` records (`runner/HttpCheck`). They hold the expected status and JSON, so they stay on the server.
- `AttemptService.submitSpring` builds one `HttpRequest` per check (method, path, Authorization, body) and one `HttpExpectation` (status, expect_json). Auth follows the validator: `basic_auth` gives `Basic base64(...)`, `bearer_token` is sent as given, and `bearer_subject` gives an HS256 JWT (1 hour) signed with the secret that the spring-010 statement names (`SpringAuth`).
- `ProcessContainerRunner.runSpring` copies the learner's file (named after its public type) and `requests.json` into the container. `tools/spring-runner/driver/.../CmSpringDriver` boots `GraderApplication` with `@SpringBootTest` and `@AutoConfigureMockMvc`, using the same bootstrap as the validator. It performs each request and prints `CM-RESULT index status base64(body)`. It holds no expected values.
- `runner/SpringJudge` parses those lines and compares them on the host, using Spring's `JsonPathExpectationsHelper` for `expect_json`, which is the matcher `jsonPath(...).value(...)` uses. A duplicate index, a missing index or a malformed line counts as a failed check. A printed verdict is ignored. A context that fails to start fails every check. A compile error returns the learner's javac log only.
- The sandbox flags are the same as for Java (`DockerCommand`): no network, read-only root, input mounted read-only, dropped capabilities, uid 65534, and memory, CPU, process and output limits.

Images (`tools/spring-runner`):
- `build-images.ps1` (or `build-images.sh`) resolves each harness's dependencies with Maven on the host, stages them with the driver and the harness sources, and builds `codemaster/spring-runner:3.5` (spring-grader) and `codemaster/spring-runner-security:3.5` (spring-grader-security). Run it once on the grading host and again after changing a harness pom or the driver. Maven needs network access the first time.
- A missing image returns an internal error (`grader is not available`), never a pass or a fail.

Limits (`Limits.spring()`): memory 512 MB, unchanged. All 22 references pass at 512 MB with the JVM heap capped at 256 MB. Wall time 30 s, up from 15 s: javac plus Spring startup took 6 to 11 s per item here, and 15 s left too little margin. Output 512 KB, up from 64 KB, so JSON bodies are not cut off. CPU is unchanged at 1.0.

Tests:
- Unit: `SpringJudgeTest`, `SpringAuthTest`, `SpringDriverTest`, `AttemptServiceSpringTest`, `SpringGradingCatalogTest`.
- Docker (`CM_DOCKER_TESTS=1`): `DockerSpringRunnerIT` runs every Spring reference through `AttemptService`, checks a wrong solution, a solution that prints fake result lines, that no expected values are readable in the container, and that a missing image is an internal error. Run it with `mvn -o test -Dtest='*Test,*IT'` after building the images.

Known limits:
- Expected values never enter the container, but learner code runs in the same process as the driver, so it can print result lines. Duplicate indexes fail the check, so a submission cannot add or replace a driver line. A submission that hardcodes the expected output for the visible examples can still pass those checks, as it can for Java items. Stopping that needs process isolation between the app and the driver, which is not built.
- Tokens for `bearer_subject` checks are sent to the container, so a learner's code can read a valid token for the subject it names. The token is valid only for that one run.
- Spring Boot 2.x items are not supported.

## 8. Known gaps and notes

- Spring Boot 2.x items still have no harness (section 7, item 2).
- Spring grading in the app works for the 22 Spring 3.5 items (section 9). The content validator still runs the same checks with `mvn`, as before.
- Grading uses two containers. The learner's gets test inputs only and prints a hash of each result; a second one, with no learner code, hashes the expected values, and the server compares them. Keep expected values out of the learner container. Learner code can still see hidden inputs while it runs. The first submission of a question after a restart is slower.
- The old `app.js` UI (served by core-api) still has a stray "null" above the sign-in fields. The React app replaces it. Do not spend time fixing the old UI.
- Python, AWS, and engineering-management content directories exist but have few or no new items.
- The Chrome-based checks used earlier are not needed for handover work. Use the Playwright suite in `e2e/`.
- Timers are client-side only (step 1 of the timer plan). The server does not enforce deadlines or record time used, and a refresh during an interview loses it. Practice mode is a count-up stopwatch that never blocks or submits. Interview mode has two timing options: per question (each limit closes that question) and whole round (one shared budget that submits everything at zero). Extra time is 1x, 1.25x or 1.5x, chosen before start. Warnings are announced at 5 and 1 minute left through a polite live region.

## 10. Resume-based interviews

Learners (or the external resume portal, signed) upload a `.pdf` or `.docx`; the file is scanned in memory before it is stored or parsed, and a verified resume tailors a mock interview. Requirements, API, portal signing, env variables and trade-offs: `docs/RESUME_INTERVIEW_REQUIREMENTS.md`. Code: `services/core-api/src/main/java/com/codemaster/resume/`, migration `V7`, page `#/resume-interview` (`services/web/src/pages/ResumeInterview.tsx`), Playwright `e2e/tests/react/resume-interview.spec.ts`. Verified resumes are written to `CODEMASTER_RESUME_STORAGE_DIR` (default `services/core-api/data/resumes`, git-ignored). Without ClamAV the API uses the built-in EICAR check only; docker compose starts ClamAV.
