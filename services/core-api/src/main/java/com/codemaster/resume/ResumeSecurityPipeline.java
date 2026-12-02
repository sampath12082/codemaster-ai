package com.codemaster.resume;

/**
 * The whole pre-storage check, run on bytes held in memory: byte-level type, structure and active content, then the
 * malware scanner. Nothing is written to disk and no text is parsed until this returns normally.
 */
public class ResumeSecurityPipeline {

    private final MalwareScannerService malware;

    public ResumeSecurityPipeline(MalwareScannerService malware) {
        this.malware = malware;
    }

    /**
     * @param claimed the kind the file extension claims
     * @throws ScanRejectedException when any check fails; the message is the reason shown to the candidate
     * @throws MalwareScannerService.ScannerUnavailableException when the antivirus could not run (fail closed)
     */
    public void check(byte[] data, FileKind claimed) throws ScanRejectedException {
        FileTypeInspector.requireMatching(data, claimed);
        try {
            switch (claimed) {
                case PDF -> PdfSecurityScanner.scan(data);
                case DOCX -> DocxSecurityScanner.scan(data, this::scanPart);
            }
        } catch (MalwareFound e) {
            throw e.finding;
        }
        scanBytes(data, "the file");
    }

    private void scanPart(String name, byte[] content) {
        if (!malware.scansInsideArchives()) {
            try {
                scanBytes(content, "the part " + name);
            } catch (ScanRejectedException e) {
                throw new MalwareFound(e);
            }
        }
    }

    private void scanBytes(byte[] data, String what) throws ScanRejectedException {
        MalwareScannerService.Result result = malware.scan(data);
        if (!result.clean()) {
            throw new ScanRejectedException("Malware detected in " + what + " (" + result.signature() + ").");
        }
    }

    /** Carries a malware finding out of the archive walk, whose callback cannot throw a checked exception. */
    private static final class MalwareFound extends RuntimeException {
        private final transient ScanRejectedException finding;

        MalwareFound(ScanRejectedException finding) {
            super(finding.getMessage(), finding);
            this.finding = finding;
        }
    }
}
