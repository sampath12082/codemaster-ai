package com.codemaster.identity;

/** Sends the link for choosing a new password. Delivery problems are logged, never thrown to the caller. */
public interface ResetMailer {

    void sendResetLink(String toEmail, String link);
}
