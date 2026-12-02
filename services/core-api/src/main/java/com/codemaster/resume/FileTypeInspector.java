package com.codemaster.resume;

/**
 * Byte-level type check. The extension the client gave must match what the bytes really are. A renamed executable
 * or script has neither a PDF header nor a zip header and is refused here.
 */
public final class FileTypeInspector {

    private static final byte[] PDF_MAGIC = {'%', 'P', 'D', 'F', '-'};
    private static final byte[] ZIP_MAGIC = {'P', 'K', 3, 4};

    private FileTypeInspector() {
    }

    public static void requireMatching(byte[] data, FileKind claimed) throws ScanRejectedException {
        switch (claimed) {
            case PDF -> {
                if (!startsWith(data, PDF_MAGIC)) {
                    throw new ScanRejectedException(
                            "The file is not a real PDF (its content does not start with a PDF header).");
                }
            }
            case DOCX -> {
                if (!startsWith(data, ZIP_MAGIC)) {
                    throw new ScanRejectedException(
                            "The file is not a real DOCX (its content is not an Office Open XML archive).");
                }
            }
        }
    }

    private static boolean startsWith(byte[] data, byte[] prefix) {
        if (data.length < prefix.length) {
            return false;
        }
        for (int i = 0; i < prefix.length; i++) {
            if (data[i] != prefix[i]) {
                return false;
            }
        }
        return true;
    }
}
