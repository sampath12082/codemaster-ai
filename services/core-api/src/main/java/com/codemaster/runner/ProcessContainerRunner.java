package com.codemaster.runner;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.stream.IntStream;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Runs learner code in a locked-down Docker container. This is the only class that starts Docker.
 * Java and Python are supported; SQL reports INTERNAL_ERROR until its driver exists.
 *
 * <p>Learner code is judged from outside its container. Its container receives only the test inputs. The
 * expected values are evaluated in a second container that holds no learner code, and the two sets of
 * hashes are compared here.
 */
@Component
@ConditionalOnProperty(name = "codemaster.runner.mode", havingValue = "docker")
public class ProcessContainerRunner implements ContainerRunner {

    static final String COMPILE_FAILED = "COMPILE_FAILED";
    private static final String SIGNATURE_MISMATCH = "Your code compiled, but the tests could not call it. "
            + "Check that the method name, parameters and return type match the signature shown.";
    private static final Duration GRACE = Duration.ofSeconds(5);

    private final Path scratchRoot;
    /** Expected hashes depend only on the content, so each set is evaluated once per application run. */
    private final Map<List<String>, List<String>> expectedCache = new ConcurrentHashMap<>();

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
            List<String> expected = expectedHashes(spec);
            ContainerOutput out = runContainer(spec, files, scriptFor(spec));
            if (out.timedOut()) {
                return new ExecutionResult(ExecutionResult.Status.TIMEOUT, true, 0, spec.tests().size(),
                        out.runtimeMs(), 0, out.stdout(), out.stderr(), List.of());
            }
            return parseOutput(spec, expected, out.exitCode(), out.stdout(), out.stderr(), out.runtimeMs());
        } catch (RunnerFailure e) {
            return internalError(spec, e.getMessage());
        }
    }

    /** Files for the learner's container, or null when the runner has no driver for the language. */
    static Map<String, String> sourceFiles(ExecutionSpec spec) {
        return switch (spec.language()) {
            case JAVA -> Map.of(JavaDriver.SOLUTION_CLASS + ".java",
                    JavaDriver.solutionSource(spec.code()), "Driver.java", JavaDriver.source(spec));
            case PYTHON -> Map.of(PythonDriver.SOLUTION_FILE, spec.code(), PythonDriver.DRIVER_FILE,
                    PythonDriver.source(spec));
            case SQL -> null;
        };
    }

    /** Files for the container that evaluates the expected values. No learner code goes in it. */
    static Map<String, String> expectedFiles(ExecutionSpec spec) {
        return switch (spec.language()) {
            case JAVA -> Map.of("Driver.java", JavaDriver.expectedSource(spec));
            case PYTHON -> Map.of(PythonDriver.DRIVER_FILE, PythonDriver.expectedSource(spec));
            case SQL -> throw new IllegalStateException("no driver for " + spec.language());
        };
    }

    /** Copies the inputs into the work directory, compiles the learner's code, then runs the driver. */
    static String scriptFor(ExecutionSpec spec) {
        return switch (spec.language()) {
            // The learner's file is compiled on its own, with no source path, so that compile messages can
            // never quote the driver and its hidden test inputs.
            case JAVA -> copyInputs() + "javac -d . -sourcepath /nonexistent " + JavaDriver.SOLUTION_CLASS
                    + ".java > compile.log 2>&1" + onCompileFailure("cat compile.log")
                    + "javac -d . -cp . Driver.java > /dev/null 2>&1"
                    + onCompileFailure("echo '" + SIGNATURE_MISMATCH + "'")
                    + "java -cp . Driver";
            case PYTHON -> copyInputs() + "python -m py_compile " + PythonDriver.SOLUTION_FILE + " > compile.log 2>&1"
                    + onCompileFailure("cat compile.log") + "python " + PythonDriver.DRIVER_FILE;
            case SQL -> throw new IllegalStateException("no driver for " + spec.language());
        };
    }

    static String expectedScriptFor(ExecutionSpec spec) {
        return switch (spec.language()) {
            case JAVA -> copyInputs() + "javac -d . Driver.java > compile.log 2>&1 && java -cp . Driver";
            case PYTHON -> copyInputs() + "python " + PythonDriver.DRIVER_FILE;
            case SQL -> throw new IllegalStateException("no driver for " + spec.language());
        };
    }

    private static String copyInputs() {
        return "cp " + DockerCommand.INPUT_MOUNT + "/* " + DockerCommand.WORK_MOUNT + "/ && "
                + "cd " + DockerCommand.WORK_MOUNT + " && ";
    }

    private static String onCompileFailure(String explain) {
        return " || { echo " + COMPILE_FAILED + "; " + explain + "; exit 3; } && ";
    }

    private List<String> expectedHashes(ExecutionSpec spec) throws RunnerFailure {
        List<String> key = new ArrayList<>(List.of(spec.language().name(), spec.image()));
        spec.tests().forEach(test -> key.add(test.expectedOutput()));
        List<String> cached = expectedCache.get(key);
        if (cached != null) {
            return cached;
        }
        ContainerOutput out = runContainer(spec, expectedFiles(spec), expectedScriptFor(spec));
        Map<Integer, String> found = ResultProtocol.hashes(out.stdout());
        if (out.timedOut() || out.exitCode() != 0 || found.size() != spec.tests().size()) {
            throw new RunnerFailure("could not evaluate the expected values (exit " + out.exitCode() + "): "
                    + out.stderr().strip());
        }
        List<String> hashes = IntStream.range(0, spec.tests().size()).mapToObj(found::get).toList();
        expectedCache.put(List.copyOf(key), hashes);
        return hashes;
    }

    private ContainerOutput runContainer(ExecutionSpec spec, Map<String, String> files, String script)
            throws RunnerFailure {
        try {
            Path dir = scratchRoot == null
                    ? Files.createTempDirectory("cm-run-")
                    : Files.createDirectories(scratchRoot.resolve(UUID.randomUUID().toString()));
            try {
                // The container runs as uid 65534, so the scratch copy must be readable by others.
                // It is deleted right after the run.
                makeReadable(dir);
                for (Map.Entry<String, String> file : files.entrySet()) {
                    Path path = dir.resolve(file.getKey());
                    Files.writeString(path, file.getValue());
                    makeReadable(path);
                }
                return execute(spec, dir, script);
            } finally {
                deleteRecursively(dir);
            }
        } catch (IOException e) {
            throw new RunnerFailure("could not prepare the run: " + e.getMessage());
        }
    }

    private ContainerOutput execute(ExecutionSpec spec, Path dir, String script) throws RunnerFailure {
        String name = "cm-" + UUID.randomUUID();
        List<String> command = DockerCommand.build(name, spec.image(), dir, spec.limits(), script);
        Process process;
        try {
            process = new ProcessBuilder(command).redirectErrorStream(false).start();
        } catch (IOException e) {
            throw new RunnerFailure("docker is not available: " + e.getMessage());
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
        try {
            if (!process.waitFor(limit.toMillis(), TimeUnit.MILLISECONDS)) {
                // Killing the docker CLI does not always stop the container, so ask Docker to remove it too.
                process.destroyForcibly();
                killContainer(name);
                return new ContainerOutput(true, -1, "", "", (System.nanoTime() - started) / 1_000_000);
            }
            String stdout = stdoutTask.get(GRACE.toMillis(), TimeUnit.MILLISECONDS);
            String stderr = stderrTask.get(GRACE.toMillis(), TimeUnit.MILLISECONDS);
            return new ContainerOutput(false, process.exitValue(), stdout, stderr,
                    (System.nanoTime() - started) / 1_000_000);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            process.destroyForcibly();
            throw new RunnerFailure("interrupted");
        } catch (ExecutionException | TimeoutException e) {
            process.destroyForcibly();
            throw new RunnerFailure("could not read output: " + e.getMessage());
        }
    }

    /** Judges the learner container's output. Package-private so it can be tested without Docker. */
    static ExecutionResult parseOutput(ExecutionSpec spec, List<String> expected, int exitCode, String stdout,
            String stderr, long runtimeMs) {
        if (exitCode == 3 && stdout.startsWith(COMPILE_FAILED)) {
            String compileLog = stdout.substring(COMPILE_FAILED.length()).strip();
            return new ExecutionResult(ExecutionResult.Status.COMPILE_ERROR, false, 0, spec.tests().size(),
                    runtimeMs, 0, "", stderr, List.of(compileLog));
        }
        // 124 is timeout(1) and 137 is SIGKILL, which Docker sends when the memory limit is hit.
        if (exitCode == 124 || exitCode == 137) {
            return new ExecutionResult(ExecutionResult.Status.TIMEOUT, true, 0, spec.tests().size(),
                    runtimeMs, 0, stdout, stderr, List.of());
        }
        if (!ResultProtocol.started(stdout)) {
            return internalError(spec, "driver produced no result (exit " + exitCode + "): " + stderr.strip());
        }
        Map<Integer, String> actual = ResultProtocol.hashes(stdout);
        // A test with no result, because it threw or the program exited early, counts as failed.
        int passed = (int) IntStream.range(0, spec.tests().size())
                .filter(i -> expected.get(i).equals(actual.get(i)))
                .count();
        return new ExecutionResult(ExecutionResult.Status.COMPLETED, true, passed, spec.tests().size() - passed,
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

    private record ContainerOutput(boolean timedOut, int exitCode, String stdout, String stderr, long runtimeMs) {
    }

    /** The run could not be carried out, which says nothing about the learner's code. */
    private static final class RunnerFailure extends Exception {
        RunnerFailure(String message) {
            super(message);
        }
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
