# CodeMaster AI

A local, version-aware practice platform for experienced Java and full-stack engineers. Coding challenges, SQL exercises, Spring Boot builds, AWS scenarios, system design, and engineering management cases, with every item tagged by technology version.

Runs entirely on your machine with Docker Compose. No paid cloud services.

## Status

Design stage. The full design is in [docs/design.html](docs/design.html).

## Planned stack

- Core API: Java 21, Spring Boot 3, Spring Security 6, Flyway, SQL Server 2022 (container)
- AI service: Python 3.12, FastAPI; AI is optional and off by default (see design section 10C)
- Web: React, TypeScript, Monaco editor
- Code execution: short-lived Docker containers with no network, memory and time limits

## Layout

See section 10B.1 of the design document.

## Security note

Services are bound to 127.0.0.1. Do not expose this platform to the public internet without first hardening the sandbox.
