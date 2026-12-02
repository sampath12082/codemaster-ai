package com.codemaster.resume;

import com.codemaster.resume.ResumeRepository.Source;
import com.codemaster.resume.ResumeRepository.Status;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Takes a resume from upload to a tailored interview: name and size checks, the in-memory security pipeline, text
 * extraction, safe storage, and the plan. A file is written to disk only after every check has passed.
 */
@Service
public class ResumeService {

    static final Duration LAUNCH_TOKEN_LIFETIME = Duration.ofMinutes(30);

    /** One upload. {@code userId} is null for the portal, which uploads on a candidate's behalf. */
    public record Upload(Long userId, String candidateRef, Source source, String filename, byte[] data) {
    }

    /** What happened to an upload. {@code launchToken} is set only for a verified portal upload. */
    public record Outcome(String id, Status status, String reason, String launchToken, ResumeProfile summary) {
    }

    public record ResumeView(String id, Status status, String reason, String mimeType, long sizeBytes,
                             ResumeProfile summary, Instant createdAt) {
    }

    public record InterviewView(String id, String resumeId, ResumeInterviewPlanner.Plan plan, Instant createdAt) {
    }

    public static class FileTooLargeException extends RuntimeException {
        public FileTooLargeException(long max) {
            super("The resume is larger than " + (max / (1024 * 1024)) + " MB.");
        }
    }

    public static class ResumeNotFoundException extends RuntimeException {
        public ResumeNotFoundException() {
            super("Resume not found.");
        }
    }

    public static class NotVerifiedException extends RuntimeException {
        public NotVerifiedException() {
            super("This resume has not passed the security check.");
        }
    }

    public static class InvalidLaunchTokenException extends RuntimeException {
        public InvalidLaunchTokenException() {
            super("This interview link is invalid, expired or already used.");
        }
    }

    private static final SecureRandom RANDOM = new SecureRandom();

    private final ResumeProperties properties;
    private final ResumeSecurityPipeline pipeline;
    private final SafeResumeStorage storage;
    private final ResumeRepository repository;
    private final ResumeInterviewPlanner planner;
    private final ObjectMapper json;
    private final Clock clock;

    public ResumeService(ResumeProperties properties, ResumeSecurityPipeline pipeline, SafeResumeStorage storage,
                         ResumeRepository repository, ResumeInterviewPlanner planner, ObjectMapper json, Clock clock) {
        this.properties = properties;
        this.pipeline = pipeline;
        this.storage = storage;
        this.repository = repository;
        this.planner = planner;
        this.json = json;
        this.clock = clock;
    }

    /**
     * @throws UploadRules.InvalidUploadException for a bad name, extension or empty file (nothing is recorded)
     * @throws FileTooLargeException over the size limit (nothing is recorded)
     * @throws MalwareScannerService.ScannerUnavailableException when the antivirus could not run (recorded as rejected)
     */
    public Outcome ingest(Upload upload) {
        FileKind claimed = UploadRules.kindFromName(upload.filename());
        byte[] data = upload.data();
        if (data.length == 0) {
            throw new UploadRules.InvalidUploadException("EMPTY_FILE", "The file is empty.");
        }
        if (data.length > properties.maxBytes()) {
            throw new FileTooLargeException(properties.maxBytes());
        }

        String id = UUID.randomUUID().toString();
        Instant now = clock.instant();
        repository.insertPending(id, upload.userId(), upload.candidateRef(), upload.source(),
                sha256Hex(upload.filename().getBytes(StandardCharsets.UTF_8)), sha256Hex(data), claimed.mimeType(),
                data.length, now);

        ResumeProfile profile;
        try {
            pipeline.check(data, claimed);
            profile = ResumeStructurer.parse(ResumeTextExtractor.extract(data, claimed));
        } catch (ScanRejectedException e) {
            return reject(id, e.getMessage());
        } catch (MalwareScannerService.ScannerUnavailableException e) {
            repository.markRejected(id, "The antivirus scanner is unavailable. Try again later.", clock.instant());
            throw e;
        } catch (IOException | RuntimeException e) {
            return reject(id, "The resume could not be read.");
        }
        if (profile.isEmpty()) {
            return reject(id, "No readable resume text was found in the file.");
        }

        String key = storage.store(data, claimed);
        String launchToken = null;
        String launchHash = null;
        Instant expires = null;
        if (upload.source() == Source.PORTAL) {
            launchToken = newToken();
            launchHash = sha256Hex(launchToken.getBytes(StandardCharsets.UTF_8));
            expires = clock.instant().plus(LAUNCH_TOKEN_LIFETIME);
        }
        try {
            repository.markVerified(id, key, claimed.mimeType(), write(profile), launchHash, expires, clock.instant());
        } catch (RuntimeException e) {
            storage.delete(key);
            throw e;
        }
        return new Outcome(id, Status.VERIFIED, null, launchToken, profile);
    }

    private Outcome reject(String id, String reason) {
        repository.markRejected(id, reason, clock.instant());
        return new Outcome(id, Status.REJECTED, reason, null, null);
    }

    /** Binds a portal resume to the signed-in learner. The token works once. */
    public ResumeView claim(long userId, String launchToken) {
        if (launchToken == null || launchToken.isBlank()) {
            throw new InvalidLaunchTokenException();
        }
        String hash = sha256Hex(launchToken.strip().getBytes(StandardCharsets.UTF_8));
        ResumeRepository.Row row = repository.findByLaunchHash(hash, clock.instant())
                .orElseThrow(InvalidLaunchTokenException::new);
        if (!repository.claim(row.id(), hash, userId)) {
            throw new InvalidLaunchTokenException();
        }
        return view(repository.find(row.id()).orElseThrow(ResumeNotFoundException::new));
    }

    public ResumeView get(long userId, String id) {
        return view(owned(userId, id));
    }

    public InterviewView startInterview(long userId, String resumeId) {
        ResumeRepository.Row row = owned(userId, resumeId);
        if (row.status() != Status.VERIFIED) {
            throw new NotVerifiedException();
        }
        ResumeInterviewPlanner.Plan plan = planner.plan(read(row.summaryJson()));
        String id = UUID.randomUUID().toString();
        Instant now = clock.instant();
        repository.insertInterview(id, row.id(), userId, write(plan), now);
        return new InterviewView(id, row.id(), plan, now);
    }

    public InterviewView getInterview(long userId, String id) {
        ResumeRepository.InterviewRow row = repository.findInterview(id)
                .filter(r -> r.userId() == userId)
                .orElseThrow(ResumeNotFoundException::new);
        try {
            return new InterviewView(row.id(), row.resumeId(),
                    json.readValue(row.planJson(), ResumeInterviewPlanner.Plan.class), row.createdAt());
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored interview plan is unreadable", e);
        }
    }

    /** Deletes the learner's own resume: the stored file, the record and the interviews built from it. */
    public void deleteOwned(long userId, String id) {
        erase(owned(userId, id));
    }

    /** Deletes every resume created before the cutoff, with its file. Returns how many were removed. */
    public int purgeCreatedBefore(Instant cutoff) {
        var expired = repository.findCreatedBefore(cutoff);
        expired.forEach(this::erase);
        return expired.size();
    }

    private void erase(ResumeRepository.Row row) {
        // The record goes first: a file left behind by a failed delete is harmless, a record without a file is not.
        repository.delete(row.id());
        if (row.storageKey() != null) {
            storage.delete(row.storageKey());
        }
    }

    private ResumeRepository.Row owned(long userId, String id) {
        return repository.find(id)
                .filter(r -> r.userId() != null && r.userId() == userId)
                .orElseThrow(ResumeNotFoundException::new);
    }

    private ResumeView view(ResumeRepository.Row row) {
        ResumeProfile summary = row.status() == Status.VERIFIED && row.summaryJson() != null ? read(row.summaryJson()) : null;
        return new ResumeView(row.id(), row.status(), row.rejectionReason(), row.mimeType(), row.sizeBytes(), summary,
                row.createdAt());
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialise " + value.getClass().getSimpleName(), e);
        }
    }

    private ResumeProfile read(String text) {
        try {
            return json.readValue(text, ResumeProfile.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Stored resume summary is unreadable", e);
        }
    }

    private static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String sha256Hex(byte[] data) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
