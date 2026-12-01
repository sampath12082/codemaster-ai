# CodeMaster AI: handover for continued development

Read this first. It covers what exists, how to run it on Windows, the content rules, and what is left to do.

## 1. What the project is

A HackerRank-style practice platform for senior Java and Spring Boot engineers.

- Backend: `services/core-api` (Java 21, Spring Boot 3.5, Spring Security JWT, Spring Data JPA, Hibernate 6.6, Flyway, SQL Server 2022 in Docker). Code grading runs in Docker with no network.
- Front end: `services/web` (React 18, Vite 5, TypeScript strict). Routes use hash URLs (`#/library`, `#/q/<id>`, `#/interview`).
- Content: YAML files in `content/<topic>/`, validated by `scripts/validate-content.py`.
- Graders: `java-driver` (compiles and runs Java against hidden tests), `python-unittest`, `spring-mockmvc` (runs MockMvc tests against a Spring reference solution under `tools/spring-grader`), `sql-server-docker` (not implemented).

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

Known harmless log line: `HHH90006001: Encountered incubating setting [hibernate.type.preferred_instant_jdbc_type]`. Schema validation passes with it.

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
- Do not add the field to existing content files just to set a value. Add it only when an item really needs a different limit.

Validate (needs PyYAML: `python -m pip install pyyaml`; Spring items also need `mvn` on PATH):
```powershell
python scripts\validate-content.py
```
It takes several minutes with the Spring items. Run it in the background or accept the wait. Exit code 1 means a failure. Items with `sql-server-docker` are reported as SKIP, which is expected.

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
3. SQL Server grader (`sql-server-docker`). Two SQL items are skipped now.
4. Backend: per-test results on submission. The API returns only `passed` and `failed` counts. Add a per-case result list to `SubmissionResult`, then show it in the React problem page.
5. React app end-to-end: done. Run `npm run test:react` from `e2e/` (32 Playwright tests: sign-in, theme switch, library filters and cards, problem submit, interview timer). The run starts its own SQL Server (compose project `cme2e`, port 14334), the core-api on port 8095 with the Docker runner, and the web build on port 5183, then removes its containers and volume. It needs Docker, JDK 21, Maven (set `MVN` if `mvn` is not on PATH), and the Playwright Chromium. It refuses ports 8081, 5173 and 1433. The old `e2e/` suite (`npm test`) still targets 8081 and does not include the React tests.
6. Publishing: pull `main`, restart the backend and rebuild the web app, then run the tunnel steps from section 3.

## 8. Known gaps and notes

- The app cannot grade Spring items. `AttemptService.submit` accepts only JAVA and PYTHON, so a Spring submission is rejected as unsupported. The `spring-mockmvc` graders run only in the content validator. Wire them into the runner before adding many more Spring items.
- Grading uses two containers. The learner's gets test inputs only and prints a hash of each result; a second one, with no learner code, hashes the expected values, and the server compares them. Keep expected values out of the learner container. Learner code can still see hidden inputs while it runs. The first submission of a question after a restart is slower.
- The old `app.js` UI (served by core-api) still has a stray "null" above the sign-in fields. The React app replaces it. Do not spend time fixing the old UI.
- Python, AWS, and engineering-management content directories exist but have few or no new items.
- The Chrome-based checks used earlier are not needed for handover work. Use the Playwright suite in `e2e/`.
- Timers are client-side only (step 1 of the timer plan). The server does not enforce deadlines or record time used, and a refresh during an interview loses it. Practice mode is a count-up stopwatch that never blocks or submits. Interview mode has two timing options: per question (each limit closes that question) and whole round (one shared budget that submits everything at zero). Extra time is 1x, 1.25x or 1.5x, chosen before start. Warnings are announced at 5 and 1 minute left through a polite live region.
