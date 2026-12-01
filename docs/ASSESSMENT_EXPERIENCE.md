# Assessment experience (target)

On 2026-12-01 the owner shared a report from a real Java coding assessment and asked for a similar
experience and coverage in CodeMaster AI. This file records what that report contained and what the app
still needs. The two questions are summarised, not copied.

## The example

A Java 21 assessment with two coding questions, each checked by test cases.

| Question | Idea | Level | Concepts | Complexity |
|---|---|---|---|---|
| Endpoint monitoring | Replace an endpoint after three consecutive errors for it; a success resets its streak; count replacements | Easy to medium | Per-key state, arrays, string parsing, single pass | O(n + m) time, O(n) space |
| Simple cipher | Shift uppercase letters back by k around the alphabet | Easy | Character arithmetic, modulo, StringBuilder | O(L) time and space |

For each question the report gave:

- The statement, an example, and a Java 21 solution
- Concepts assessed
- Time and space complexity
- Edge cases (resets, interleaved keys, wraparound, shifts larger than 26)
- How hard the question probes: state handling, edge-case reasoning, algorithm complexity
- Follow-up extensions (a map for sparse ids, configurable threshold, concurrency, unit tests)

For the whole assessment it gave: result per question, skills shown by both and by each, an overall
difficulty estimate, who the set is suitable for, what it does **not** assess, and follow-up interview
topics. It noted that passing visible tests does not prove the hidden tests pass.

## Gap and plan

| Capability | State | Next step |
|---|---|---|
| One timer for the whole set | Done (mock interview, "whole round") | |
| Run sample tests separately from submitting | In progress with the error explanations | |
| Input, expected and actual for visible tests | In progress with the error explanations | |
| Realistic scenario questions (event logs, state tracking) | Few | Write original questions in this style |
| Post-assessment report: concepts, complexity, edge cases, follow-ups | Missing | Add `assessment` notes to question files, returned only after submission |
| Reference solution shown after the assessment | Missing, never exposed today | Owner to decide: it reveals answers for reattempts |
| Skills summary, suitability and what was not assessed | Missing | Build from skills and concept tags (see the coverage map) |

Question text from other assessment platforms must not be copied; write original questions that test the
same skills.
