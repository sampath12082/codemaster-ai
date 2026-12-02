package com.codemaster.resume;

/** A resume failed one of the security checks. The message is safe to show to the candidate. */
public class ScanRejectedException extends Exception {

    public ScanRejectedException(String reason) {
        super(reason);
    }
}
