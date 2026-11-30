package com.codemaster.runner;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Runs learner code in a locked-down Docker container. This is the only class that starts Docker.
 * Java and Python are supported; SQL reports INTERNAL_ERROR until its driver exists.
 */
@Component
@ConditionalOnProperty(name = "codemaster.runner.mode", havingValue = "docker")
public class ProcessContainerRunner implements ContainerRunner {

    static final String COMPILE_FAILED = "COMPILE_FAILED";
    private static final Pattern RESULT = Pattern.compile("PASSED (\\d+) FAILED (\\d+)");
    private static final Duration GRACE = Duration.ofSeconds(5);

    private final Path scratchRoot;

    public ProcessContainerRunner() {
        this(null);
    }

    ProcessContainerRunner(Path scratchRoot) {
        this.scratchRoot = scratchRoot;
    }

    @Override
    public ExecutionResult run(ExecutionSpec spec) {
        Map<String, String> files = sourceFiles(spec);
        if (files == null) {
            return internalError(spec, spec.language() + " is not supported by the Docker runner yet");
        }
        try {
            Path dir = scratchRoot == null
                    ? Files.createTempDirectory("cm-run-")
                    : Files.createDirectories(scratchRoot.resolve(UUID.randomUUID().toString()));
            try {
                // The container runs as uid 65534, so the scratch copy must be readable by others.
                // Only the learner's code goes in here, and it is deleted right after the run.
                makeReadable(dir);
                for (Map.Entry<String, String> file : files.entrySet()) {
                    Path path = dir.resolve(file.getKey());
                    // The learner's code is a full solution file. It is written as-is.
                    Files.writeString(path, file.getValue());
                    makeReadable(path);
                }
                return execute(spec, dir);
            } finally {
                deleteRecursively(dir);
            }
        } catch (IOException e) {
            return internalError(spec, "could not prepare the run: " + e.getMessage());
        }
    }

    /** Files to write for a language, or null when the runner has no driver for it. */
    static Map<String, String> sourceFiles(ExecutionSpec spec) {
        return switch (spec.language()) {
            case JAVA -> Map.of(JavaDriver.SOLUTION_CLASS + ".java", spec.code(), "Driver.java", JavaDriver.source(spec));
            case PYTHON -> Map.of(PythonDriver.SOLUTION_FILE, spec.code(), PythonDriver.DRIVER_FILE,
                    PythonDriver.source(spec));
            case SQL -> null;
        };
    }

    /** Copies the inputs into the work directory, compiles the learner's code, then runs the driver. */
    static String scriptFor(ExecutionSpec spec) {
        String copy = "cp " + DockerCommand.INPUT_MOUNT + "/* " + DockerCommand.WORK_MOUNT + "/ && "
                + "cd " + DockerCommand.WORK_MOUNT + " && ";
        String onCompileFailure = " || { echo " + COMPILE_FAILED + "; cat compile.log; exit 3; } && ";
        return switch (spec.language()) {
            case JAVA -> copy + "javac -d . " + JavaDriver.SOLUTION_CLASS + ".java Driver.java > compile.log 2>&1"
                    + onCompileFailure + "java -cp . Driver";
            case PYTHON -> copy + "python -m py_compile " + PythonDriver.SOLUTION_FILE + " > compile.log 2>&1"
                    + onCompileFailure + "python " + PythonDriver.DRIVER_FILE;
            case SQL -> throw new IllegalStateException("no driver for " + spec.language());
        };
    }

    private ExecutionResult execute(ExecutionSpec spec, Path dir) {
        String name = "cm-" + UUID.randomUUID();
        String script = scriptFor(spec);
        List<String> command = DockerCommand.build(name, spec.image(), dir, spec.limits(), script);
        Process process;
        try {
            process = new ProcessBuilder(command).redirectErrorStream(false).start();
        } catch (IOException e) {
            return internalError(spec, "docker is not available: " + e.getMessage());
        }

        long started = System.nanoTime();
        Duration limit = spec.limits().wallTime().plus(GRACE);
        int maxBytes = Math.toIntExact(spec.limits().maxOutputKb() * 1024L);
        // Read both streams in their own threads. Reading them on this thread would block until the
        // container exits, so a container that never exits would never reach the timeout below.
        FutureTask<String> stdoutTask = new FutureTask<>(() -> readCapped(process.getInputStream(), maxBytes));
        FutureTask<String> stderrTask = new FutureTask<>(() -> readCapped(process.getErrorStream(), maxBytes));
        Thread.startVirtualThread(stdoutTask);
        Thread.startVirtualThread(stderrTask);
        boolean finished;
        String stdout;
        String stderr;
        try {
            finished = process.waitFor(limit.toMillis(), TimeUnit.MILLISECONDS);
            if (!finished) {
                // Killing the docker CLI does not always stop the container, so ask Docker to remove it too.
                process.destroyForcibly();
                killContainer(name);
                long elapsed = (System.nanoTime() - started) / 1_000_000;
                return new ExecutionResult(ExecutionResult.Status.TIMEOUT, true, 0, spec.tests().size(),
                        elapsed, 0, "", "", List.of());
            }
            stdout = stdoutTask.get(GRACE.toMillis(), TimeUnit.MILLISECONDS);
            stderr = stderrTask.get(GRACE.toMillis(), TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            process.destroyForcibly();
            return internalError(spec, "interrupted");
        } catch (ExecutionException | TimeoutException e) {
            process.destroyForcibly();
            return internalError(spec, "could not read output: " + e.getMessage());
        }
        long runtimeMs = (System.nanoTime() - started) / 1_000_000;
        if (!finished) {
            // Killing the docker CLI does not always stop the container, so ask Docker to remove it too.
            process.destroyForcibly();
            killContainer(name);
            return new ExecutionResult(ExecutionResult.Status.TIMEOUT, true, 0, spec.tests().size(),
                    runtimeMs, 0, stdout, stderr, List.of());
        }
        return parseOutput(spec, process.exitValue(), stdout, stderr, runtimeMs);
    }

    /** Parses the driver output. Package-private so it can be tested without Docker. */
    static ExecutionResult parseOutput(ExecutionSpec spec, int exitCode, String stdout, String stderr, long runtimeMs) {
        if (stdout.contains(COMPILE_FAILED)) {
            String compileLog = stdout.substring(stdout.indexOf(COMPILE_FAILED) + COMPILE_FAILED.length()).strip();
            return new ExecutionResult(ExecutionResult.Status.COMPILE_ERROR, false, 0, spec.tests().size(),
                    runtimeMs, 0, "", stderr, List.of(compileLog));
        }
        Matcher m = RESULT.matcher(stdout);
        // 124 is timeout(1) and 137 is SIGKILL, which Docker sends when the memory limit is hit.
        if (exitCode == 124 || exitCode == 137) {
            return new ExecutionResult(ExecutionResult.Status.TIMEOUT, true, 0, spec.tests().size(),
                    runtimeMs, 0, stdout, stderr, List.of());
        }
        if (!m.find()) {
            return internalError(spec, "driver produced no result (exit " + exitCode + "): " + stderr.strip());
        }
        return new ExecutionResult(ExecutionResult.Status.COMPLETED, true,
                Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)),
                runtimeMs, 0, stdout, stderr, List.of());
    }

    private void killContainer(String name) {
        try {
            new ProcessBuilder("docker", "rm", "-f", name).start().waitFor(10, TimeUnit.SECONDS);
        } catch (IOException e) {
            // Best effort. The container also runs with --rm and a pids limit.
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private static String readCapped(InputStream in, int maxBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) != -1) {
            int room = maxBytes - out.size();
            if (room <= 0) {
                break;
            }
            out.write(buf, 0, Math.min(n, room));
        }
        return out.toString(StandardCharsets.UTF_8);
    }

    private static ExecutionResult internalError(ExecutionSpec spec, String message) {
        return new ExecutionResult(ExecutionResult.Status.INTERNAL_ERROR, false, 0, spec.tests().size(),
                0, 0, "", message, List.of());
    }

    private static void makeReadable(Path path) {
        try {
            Files.setPosixFilePermissions(path, java.nio.file.attribute.PosixFilePermissions.fromString(
                    Files.isDirectory(path) ? "rwxr-xr-x" : "rw-r--r--"));
        } catch (UnsupportedOperationException | IOException e) {
            // Not a POSIX file system, so the permissions are already as readable as the OS allows.
        }
    }

    private static void deleteRecursively(Path dir) {
        try (var walk = Files.walk(dir)) {
            walk.sorted(java.util.Comparator.reverseOrder()).forEach(p -> p.toFile().delete());
        } catch (IOException e) {
            // Best effort cleanup of the scratch copy of learner code.
        }
    }
}
