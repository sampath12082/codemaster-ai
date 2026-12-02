package com.codemaster.resume;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.nio.file.attribute.PosixFilePermissions;
import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Keeps verified resumes under names the server generates. The client's file name is never part of the path, and a
 * stored key is checked against a strict pattern and resolved inside the storage root before any read or delete.
 * Files are plain data: no execute permission is set, and the directory is never served over HTTP.
 */
public class SafeResumeStorage {

    private static final Pattern KEY = Pattern.compile(
            "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(pdf|docx)");

    private final Path root;

    public SafeResumeStorage(Path root) {
        // The directory is created on the first write, so starting the API (or a test) leaves no empty folder behind.
        this.root = root.toAbsolutePath().normalize();
    }

    /** Writes the bytes under a new UUID name and returns that name (the storage key). */
    public String store(byte[] data, FileKind kind) {
        String key = UUID.randomUUID() + "." + kind.extension();
        Path target = resolve(key);
        try {
            Files.createDirectories(root);
            Files.write(target, data, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
            restrict(target);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot store the resume", e);
        }
        return key;
    }

    public byte[] read(String key) {
        try {
            return Files.readAllBytes(resolve(key));
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read the resume", e);
        }
    }

    public void delete(String key) {
        try {
            Files.deleteIfExists(resolve(key));
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot delete the resume", e);
        }
    }

    public boolean exists(String key) {
        return Files.exists(resolve(key));
    }

    public Path root() {
        return root;
    }

    private Path resolve(String key) {
        if (key == null || !KEY.matcher(key).matches()) {
            throw new IllegalArgumentException("Not a valid resume storage key");
        }
        Path path = root.resolve(key).normalize();
        if (!path.startsWith(root) || !path.getParent().equals(root)) {
            throw new IllegalArgumentException("Resume path escapes the storage directory");
        }
        return path;
    }

    private static void restrict(Path file) {
        try {
            Files.setPosixFilePermissions(file, PosixFilePermissions.fromString("rw-------"));
        } catch (UnsupportedOperationException | IOException ignored) {
            // Windows file systems have no POSIX permissions; the file is still never marked executable by this code.
        }
    }
}
