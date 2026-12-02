package com.codemaster.resume;

import java.util.Locale;

/**
 * Checks on what the client says about the file: its name and extension. The name is never used as a path (storage
 * makes its own), but a name that tries to climb directories is a hostile upload and is refused outright.
 */
public final class UploadRules {

    private UploadRules() {
    }

    /** Thrown for a name or extension that is not acceptable. {@code code} is the stable API code. */
    public static class InvalidUploadException extends RuntimeException {
        private final String code;

        public InvalidUploadException(String code, String message) {
            super(message);
            this.code = code;
        }

        public String code() {
            return code;
        }
    }

    /** Returns the kind the extension claims (pdf or docx) or throws. */
    public static FileKind kindFromName(String filename) {
        if (filename == null || filename.isBlank()) {
            throw new InvalidUploadException("INVALID_FILENAME", "The file has no name.");
        }
        if (filename.length() > 255) {
            throw new InvalidUploadException("INVALID_FILENAME", "The file name is too long.");
        }
        for (char c : filename.toCharArray()) {
            if (c < 0x20 || c == 0x7f) {
                throw new InvalidUploadException("INVALID_FILENAME", "The file name contains control characters.");
            }
        }
        if (filename.contains("/") || filename.contains("\\") || filename.contains("..")) {
            throw new InvalidUploadException("INVALID_FILENAME", "The file name must not contain path segments.");
        }
        int dot = filename.lastIndexOf('.');
        String extension = dot < 0 ? "" : filename.substring(dot + 1).toLowerCase(Locale.ROOT);
        return switch (extension) {
            case "pdf" -> FileKind.PDF;
            case "docx" -> FileKind.DOCX;
            default -> throw new InvalidUploadException("UNSUPPORTED_FILE_TYPE",
                    "Only .pdf and .docx resumes are accepted.");
        };
    }
}
