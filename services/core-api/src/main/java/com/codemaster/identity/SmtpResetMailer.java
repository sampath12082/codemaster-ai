package com.codemaster.identity;

import java.util.Properties;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.stereotype.Component;

/**
 * Sends reset emails through an SMTP account (a Gmail address with an app password works). With no account set
 * the request is accepted and a warning is logged, so sign-in keeps working and nothing leaks to the caller.
 * The send runs on its own thread, so the response time does not show whether an address has an account.
 */
@Component
class SmtpResetMailer implements ResetMailer {

    private static final Logger LOG = LoggerFactory.getLogger(SmtpResetMailer.class);

    private final JavaMailSenderImpl sender = new JavaMailSenderImpl();
    private final String from;
    private final boolean configured;
    private final ExecutorService worker = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "reset-mail");
        thread.setDaemon(true);
        return thread;
    });

    SmtpResetMailer(
            @Value("${codemaster.mail.host:smtp.gmail.com}") String host,
            @Value("${codemaster.mail.port:587}") int port,
            @Value("${codemaster.mail.username:}") String username,
            @Value("${codemaster.mail.password:}") String password,
            @Value("${codemaster.mail.from:}") String from) {
        this.configured = !username.isBlank() && !password.isBlank();
        this.from = from.isBlank() ? username : from;
        sender.setHost(host);
        sender.setPort(port);
        sender.setUsername(username);
        sender.setPassword(password);
        Properties props = sender.getJavaMailProperties();
        props.put("mail.smtp.auth", "true");
        props.put("mail.smtp.starttls.enable", "true");
        props.put("mail.smtp.starttls.required", "true");
        props.put("mail.smtp.connectiontimeout", "10000");
        props.put("mail.smtp.timeout", "10000");
        props.put("mail.smtp.writetimeout", "10000");
    }

    @Override
    public void sendResetLink(String toEmail, String link) {
        if (!configured) {
            LOG.warn("A password reset was requested but no mail account is set. Add CODEMASTER_MAIL_USERNAME and "
                    + "CODEMASTER_MAIL_PASSWORD to .env and restart the backend.");
            return;
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(toEmail);
        message.setSubject("Reset your CodeMaster AI password");
        message.setText("Someone asked to reset the password for your CodeMaster AI account.\n\n"
                + "Open this link within one hour to choose a new password:\n" + link + "\n\n"
                + "If you did not ask for this, ignore this email. Your password has not changed.");
        worker.submit(() -> {
            try {
                sender.send(message);
            } catch (RuntimeException e) {
                LOG.error("Could not send a password reset email: {}", e.getMessage());
            }
        });
    }
}
