package com.codemaster.runner;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Runs learner code in a locked-down Docker container. This is the only class that starts Docker.
 * Java is supported; Python and SQL report INTERNAL_ERROR until their drivers exist.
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
        if (spec.language() != Language.JAVA) {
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
                Path solution = dir.resolve(JavaDriver.SOLUTION_CLASS + ".java");
                Path driver = dir.resolve("Driver.java");
                // The learner's code is a full Solution class. It is written as-is.
                Files.writeString(solution, spec.code());
                Files.writeString(driver, JavaDriver.source(spec));
                makeReadable(solution);
                makeReadable(driver);
                return execute(spec, dir);
            } finally {
                deleteRecursively(dir);
            }
        } catch (IOException e) {
            return internalError(spec, "could not prepare the run: " + e.getMessage());
        }
    }

    private ExecutionResult execute(ExecutionSpec spec, Path dir) {
        String name = "cm-" + UUID.randomUUID();
        String script = "cp " + DockerCommand.INPUT_MOUNT + "/*.java " + DockerCommand.WORK_MOUNT + "/ && "
                + "cd " + DockerCommand.WORK_MOUNT + " && "
                + "javac -d . " + JavaDriver.SOLUTION_CLASS + ".java Driver.java > compile.log 2>&1 "
                + "|| { echo " + COMPILE_FAILED + "; cat compile.log; exit 3; } && "
                + "java -cp . Driver";
        List<String> command = DockerCommand.build(name, spec.image(), dir, spec.limits(), script);
        Process process;
        try {
            process = new ProcessBuilder(command).redirectErrorStream(false).start();
        } catch (IOException e) {
            return internalError(spec, "docker is not available: " + e.getMessage());
        }

        long started = System.nanoTime();
        Duration limit = spec.limits().wallTime().plus(GRACE);
        boolean finished;
        String stdout;
        String stderr;
        try {
            stdout = readCapped(process.getInputStream(), spec.limits().maxOutputKb() * 1024);
            stderr = readCapped(process.getErrorStream(), spec.limits().maxOutputKb() * 1024);
            finished = process.waitFor(limit.toMillis(), TimeUnit.MILLISECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            process.destroyForcibly();
            return internalError(spec, "interrupted");
        } catch (IOException e) {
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
