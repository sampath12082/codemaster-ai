package com.codemaster.resume;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

/**
 * The multipart limit is enforced by the servlet container before the controller runs, so the refusal cannot be
 * written by the controller. This answers it with the same JSON error shape as the rest of the resume API.
 */
@RestControllerAdvice
public class UploadLimitAdvice {

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    ResponseEntity<Map<String, String>> tooLarge() {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                .body(Map.of("error", "The resume is larger than 5 MB.", "code", "FILE_TOO_LARGE"));
    }

    @ExceptionHandler(MissingServletRequestPartException.class)
    ResponseEntity<Map<String, String>> missingPart() {
        return ResponseEntity.badRequest()
                .body(Map.of("error", "Attach the resume as the multipart field \"file\".", "code", "FILE_MISSING"));
    }
}
