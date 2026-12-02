package com.codemaster.resume;

import com.codemaster.resume.ResumeRepository.Source;
import com.codemaster.resume.ResumeRepository.Status;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Resume upload and resume-based interviews. {@code POST /ingest} accepts a learner's token or the portal's signed
 * request; every other path is for signed-in learners only and returns only the caller's own resumes.
 */
@RestController
@RequestMapping("/api/v1")
public class ResumeController {

    public record ClaimRequest(String token) {
    }

    private final ResumeService resumes;
    private final UploadRateLimiter limiter;
    private final String publicUrl;

    public ResumeController(ResumeService resumes, UploadRateLimiter limiter,
                            @Value("${codemaster.public-url:https://codemaster.chaitrasmicrogreens.com}") String publicUrl) {
        this.resumes = resumes;
        this.limiter = limiter;
        this.publicUrl = publicUrl.endsWith("/") ? publicUrl.substring(0, publicUrl.length() - 1) : publicUrl;
    }

    @PostMapping(path = "/resumes/ingest", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> ingest(@RequestPart("file") MultipartFile file,
                                                      Authentication authentication) throws IOException {
        // Counted before the file is read, so every attempt uses up the caller's allowance.
        limiter.acquire(authentication instanceof PortalAuthenticationFilter.PortalAuthentication p
                ? "portal:" + p.candidateRef() : "user:" + authentication.getName());
        byte[] data = file.getBytes();
        ResumeService.Upload upload;
        if (authentication instanceof PortalAuthenticationFilter.PortalAuthentication portal) {
            if (!portal.contentSha256().equals(ResumeService.sha256Hex(data))) {
                throw new PortalHashMismatchException();
            }
            upload = new ResumeService.Upload(null, portal.candidateRef(), Source.PORTAL, file.getOriginalFilename(), data);
        } else {
            upload = new ResumeService.Upload(Long.parseLong(authentication.getName()), null, Source.USER,
                    file.getOriginalFilename(), data);
        }

        ResumeService.Outcome outcome = resumes.ingest(upload);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("resumeId", outcome.id());
        body.put("status", outcome.status());
        if (outcome.status() == Status.REJECTED) {
            body.put("error", outcome.reason());
            body.put("code", "SCAN_REJECTED");
            body.put("reason", outcome.reason());
            return ResponseEntity.status(HttpStatus.UNPROCESSABLE_ENTITY).body(body);
        }
        body.put("summary", outcome.summary());
        if (outcome.launchToken() != null) {
            body.put("launchToken", outcome.launchToken());
            body.put("launchUrl", publicUrl + "/#/resume-interview?token=" + outcome.launchToken());
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PostMapping("/resumes/claim")
    public ResumeService.ResumeView claim(@RequestBody ClaimRequest request, Authentication authentication) {
        return resumes.claim(userId(authentication), request.token());
    }

    @DeleteMapping("/resumes/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id, Authentication authentication) {
        resumes.deleteOwned(userId(authentication), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/resumes/{id}")
    public ResumeService.ResumeView get(@PathVariable String id, Authentication authentication) {
        return resumes.get(userId(authentication), id);
    }

    @PostMapping("/resumes/{id}/interview")
    public ResponseEntity<ResumeService.InterviewView> start(@PathVariable String id, Authentication authentication) {
        return ResponseEntity.status(HttpStatus.CREATED).body(resumes.startInterview(userId(authentication), id));
    }

    @GetMapping("/resume-interviews/{id}")
    public ResumeService.InterviewView interview(@PathVariable String id, Authentication authentication) {
        return resumes.getInterview(userId(authentication), id);
    }

    private static long userId(Authentication authentication) {
        if (authentication instanceof PortalAuthenticationFilter.PortalAuthentication) {
            throw new ForbiddenForPortalException();
        }
        return Long.parseLong(authentication.getName());
    }

    static final class PortalHashMismatchException extends RuntimeException {
        PortalHashMismatchException() {
            super("The file does not match the SHA-256 the portal signed.");
        }
    }

    static final class ForbiddenForPortalException extends RuntimeException {
    }

    @ExceptionHandler(UploadRules.InvalidUploadException.class)
    ResponseEntity<Map<String, String>> invalid(UploadRules.InvalidUploadException e) {
        return error(HttpStatus.BAD_REQUEST, e.code(), e.getMessage());
    }

    @ExceptionHandler(ResumeService.FileTooLargeException.class)
    ResponseEntity<Map<String, String>> tooLarge(ResumeService.FileTooLargeException e) {
        return error(HttpStatus.PAYLOAD_TOO_LARGE, "FILE_TOO_LARGE", e.getMessage());
    }

    @ExceptionHandler(UploadRateLimiter.LimitExceededException.class)
    ResponseEntity<Map<String, String>> rateLimited(UploadRateLimiter.LimitExceededException e) {
        return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                .header("Retry-After", String.valueOf(e.retryAfterSeconds()))
                .body(Map.of("error", e.getMessage(), "code", "UPLOAD_RATE_LIMITED"));
    }

    @ExceptionHandler(PortalHashMismatchException.class)
    ResponseEntity<Map<String, String>> hashMismatch(PortalHashMismatchException e) {
        return error(HttpStatus.UNAUTHORIZED, "PORTAL_AUTH_FAILED", e.getMessage());
    }

    @ExceptionHandler(ForbiddenForPortalException.class)
    ResponseEntity<Map<String, String>> portalForbidden() {
        return error(HttpStatus.FORBIDDEN, "PORTAL_NOT_ALLOWED", "The portal credential only works for resume ingestion.");
    }

    @ExceptionHandler(ResumeService.ResumeNotFoundException.class)
    ResponseEntity<Map<String, String>> notFound(ResumeService.ResumeNotFoundException e) {
        return error(HttpStatus.NOT_FOUND, "RESUME_NOT_FOUND", e.getMessage());
    }

    @ExceptionHandler(ResumeService.NotVerifiedException.class)
    ResponseEntity<Map<String, String>> notVerified(ResumeService.NotVerifiedException e) {
        return error(HttpStatus.CONFLICT, "RESUME_NOT_VERIFIED", e.getMessage());
    }

    @ExceptionHandler(ResumeService.InvalidLaunchTokenException.class)
    ResponseEntity<Map<String, String>> badToken(ResumeService.InvalidLaunchTokenException e) {
        return error(HttpStatus.NOT_FOUND, "LAUNCH_TOKEN_INVALID", e.getMessage());
    }

    @ExceptionHandler(MalwareScannerService.ScannerUnavailableException.class)
    ResponseEntity<Map<String, String>> scannerDown(MalwareScannerService.ScannerUnavailableException e) {
        return error(HttpStatus.SERVICE_UNAVAILABLE, "SCANNER_UNAVAILABLE",
                "The antivirus scanner is unavailable. The resume was not accepted; try again later.");
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus status, String code, String message) {
        return ResponseEntity.status(status).body(Map.of("error", message, "code", code));
    }
}
