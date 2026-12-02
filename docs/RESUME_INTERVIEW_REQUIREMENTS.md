# Resume-based mock interviews: requirements and design

Status: in progress on branch `feat/resume-security-interview`. This file is the tracked copy of the request (priority work, 2026-12-02) plus the design decisions made while building it.

## Goal

Resume files arrive from an **external portal** (or a signed-in learner's upload). Each file passes a zero-trust security pipeline *before* it is stored or parsed. Only `.pdf` and `.docx` are accepted. A verified resume tailors a mock interview to the candidate's real stack and projects.

## Requirements

1. **Schema** (`V7__add_resume_interview_tables.sql`, valid on SQL Server 2022 and H2 in MSSQLServer mode): `resume` (UUID id, user reference, candidate reference, sanitized storage key, SHA-256 of the original filename, MIME type, size, scan status `PENDING | VERIFIED | REJECTED`, rejection reason, structured JSON summary, launch-token hash and expiry, timestamps) and `resume_interview` (links an interview session to a verified resume; holds the generated plan).
2. **Ingestion endpoint** `POST /api/v1/resumes/ingest`: multipart, authenticated by a learner JWT *or* by the portal (API key + HMAC-SHA256 signature over timestamp, candidate reference and the file's SHA-256, with a clock-skew window and replay rejection). 5 MB limit (413 over it). Only `.pdf` / `.docx` extensions; `.doc .txt .rtf .exe .zip` and anything else is rejected at once. The portal credential works on this one path only.
3. **Zero-trust scan, in memory, before any write or parse:**
   - magic bytes: `%PDF-` for PDF; real OOXML zip with `[Content_Types].xml` and `word/document.xml` for DOCX; client `Content-Type` and extension are never trusted;
   - PDF (PDFBox): reject `/JavaScript /JS /Launch /EmbeddedFile /OpenAction /AA` (and name-obfuscated forms, and encrypted files that cannot be inspected);
   - DOCX: reject `vbaProject.bin`, macro-enabled content types, external relationships (`TargetMode="External"`), ActiveX/OLE embeddings, DOCTYPE/XXE in any XML part (parsers use `disallow-doctype-decl`), zip-slip names and zip bombs;
   - `MalwareScannerService` interface: ClamAV TCP `INSTREAM` adapter (`clamav.host` / `clamav.port`) and a local signature fallback (EICAR) for Windows/H2 runs; ClamAV down means fail closed;
   - storage only for `VERIFIED` files, under generated UUID names in a dedicated directory; path traversal in the client filename can never reach the file system.
4. **Parsing and interview**: PDFBox text for PDF, POI `XWPFDocument` for DOCX; structured into Technical Skills, Experience, Projects, Education; a deterministic planner (no outside service ever sees resume text) selects catalog questions matching the stack and writes project/experience follow-ups and a coding focus.
5. **Web** (hash routes): `#/resume-interview` (upload) and `#/resume-interview?token=...` (portal redirect). Accessible status states: `Scanning Resume...`, `Security Check Failed: <Reason>`, `Resume Verified — Starting Interview`. Zero axe violations.
6. **Quality gates**: JUnit 5 on H2 with Flyway V1-V7; Vitest + strict `tsc`; Playwright + axe; `mvn clean verify`; `npm run build`.

## Decisions

- The portal flow returns a one-time **launch token** (hashed at rest, 30 min). The candidate opens `#/resume-interview?token=...`, signs in, and the token binds the resume to their account (`POST /api/v1/resumes/claim`).
- The scan runs synchronously inside the request; `PENDING` is the state while it runs, and the final state is written before the response.
- No LLM is called. "AI interview generation" here is a local, deterministic planner, so resumes (personal data) never leave the machine.
- The original filename is stored only as a SHA-256 hash; the display name is not kept.

## Configuration (env)

| Variable | Default | Meaning |
|---|---|---|
| `CODEMASTER_RESUME_STORAGE_DIR` | `./data/resumes` | Where verified resumes are written |
| `CODEMASTER_RESUME_MAX_BYTES` | `5242880` | Upload limit |
| `CODEMASTER_PORTAL_API_KEY` | empty (portal disabled) | Portal key id sent in `X-Portal-Key` |
| `CODEMASTER_PORTAL_HMAC_SECRET` | empty (portal disabled) | HMAC secret, 32+ bytes |
| `CODEMASTER_RESUME_UPLOADS_MAX` / `CODEMASTER_RESUME_UPLOADS_WINDOW_MINUTES` | `5` / `10` | Upload attempts allowed per learner (or portal candidate) per window |
| `CODEMASTER_RESUME_RETENTION_DAYS` | `30` | Resumes older than this are deleted daily at 03:30 (0 keeps them) |
| `CLAMAV_ENABLED` | `false` | Use the ClamAV daemon |
| `CLAMAV_HOST` / `CLAMAV_PORT` | `localhost` / `3310` | ClamAV daemon |

## API

| Call | Who | Result |
|---|---|---|
| `POST /api/v1/resumes/ingest` (multipart field `file`) | learner JWT, or the portal (signed headers) | `201 {resumeId, status:"VERIFIED", summary, launchToken?, launchUrl?}`; `422 {code:"SCAN_REJECTED", reason}`; `400 UNSUPPORTED_FILE_TYPE / INVALID_FILENAME / EMPTY_FILE / FILE_MISSING`; `413 FILE_TOO_LARGE`; `401 PORTAL_AUTH_FAILED`; `503 SCANNER_UNAVAILABLE`; `429 UPLOAD_RATE_LIMITED` (with `Retry-After`) |
| `POST /api/v1/resumes/claim {token}` | learner | binds a portal resume to the learner; the token works once for 30 minutes |
| `GET /api/v1/resumes/{id}` | owner | status, reason, summary |
| `POST /api/v1/resumes/{id}/interview` | owner, VERIFIED only | `201 {id, plan}`; `409 RESUME_NOT_VERIFIED` otherwise |
| `GET /api/v1/resume-interviews/{id}` | owner | the stored plan |
| `DELETE /api/v1/resumes/{id}` | owner | `204`; removes the file, the record and its interviews |

Portal request headers: `X-Portal-Key`, `X-Portal-Timestamp` (epoch seconds, within 5 minutes), `X-Portal-Candidate` (1-100 chars of `A-Za-z0-9._@:-`), `X-Portal-Content-Sha256` (hex SHA-256 of the file) and `X-Portal-Signature` = hex HMAC-SHA256 over `timestamp \n candidate \n sha256` with `CODEMASTER_PORTAL_HMAC_SECRET`. Each signature works once. The portal credential is accepted on the ingest path only.

## Known trade-offs

- **Hyperlinks in a DOCX are external relationships**, so a resume containing a clickable LinkedIn or GitHub link is refused, as the requirement says (`TargetMode="External"`). The candidate can paste the address as plain text. Allowing hyperlink relationships alone (never templates, OLE or images) would be a one-line change in `DocxSecurityScanner` if this proves too strict.
- Encrypted PDFs are refused because they cannot be inspected.
- The local fallback scanner knows only the EICAR string. On the owner's PC without ClamAV it proves the pipeline blocks a detected file but is not antivirus protection; run the compose stack (ClamAV on) for that.
- The replay cache for portal signatures is in memory, so it resets when the API restarts (the 5 minute clock window still applies).
- Rejected files leave a row (reason, hashes) but no file. Every resume, with its file and interview plans, is deleted after `retention-days`, or at once by its owner (`DELETE`). Deleting a resume also deletes the interviews built from it.
- The upload limit counts every attempt (rejected ones too) and is kept in memory, so it resets when the API restarts.
