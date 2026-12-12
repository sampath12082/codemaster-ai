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
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.FutureTask;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.stream.IntStream;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

/**
 * Runs learner code in a locked-down Docker container. This is the only class that starts Docker.
 * Java, Python, Spring and SQL Server are supported.
 *
 * <p>Learner code is judged from outside its container. Each run gets only the test inputs of its own
 * tier. Visible tests run in a container that never receives a hidden input, so a learner's code cannot
 * carry a hidden value into a visible result. The hidden run reports only server-chosen categories. The
 * expected values are evaluated in a third container that holds no learner code, and the hashes are
 * compared here.
 */
@Component
@ConditionalOnProperty(name = "codemaster.runner.mode", havingValue = "docker")
public class ProcessContainerRunner implements ContainerRunner {

    static final String COMPILE_FAILED = "COMPILE_FAILED";
    static final String SIGNATURE_MISMATCH = "Your code compiled, but the tests could not call it. "
            + "Check that the method name, parameters and return type match the signature shown.";
    private static final Duration GRACE = Duration.ofSeconds(5);

    /** Images already found on this host. Checked once, so a grading run pays for one inspect at most. */
    private static final Set<String> READY_IMAGES = ConcurrentHashMap.newKeySet();

    private final Path scratchRoot;
    /** Expected hashes depend only on the content, so each set is evaluated once per application run. */
    private final Map<List<String>, List<String>> expectedCache = new ConcurrentHashMap<>();

    public ProcessContainerRunner() {
        this(null);
    }

    ProcessContainerRunner(Path scratchRoot) {
        this.scratchRoot = scratchRoot;
    }

    /** Grades every test: the visible run, then the hidden run in a container of its own. */
    @Override
    public ExecutionResult run(ExecutionSpec spec) {
        return grade(spec, true);
    }

    /** Runs the visible tests only. Nothing from the hidden tests is run, read or reported. */
    @Override
    public ExecutionResult runSamples(ExecutionSpec spec) {
        return grade(spec, false);
    }

    /**
     * Runs the learner's code on the learner's own input. Only the learner's file and that input reach the
     * container. There is no expected container, so no expected value is evaluated or compared.
     */
    @Override
    public ExecutionResult runCustom(ExecutionSpec spec) {
        try {
            List<TestCase> tests = spec.tests();
            ContainerOutput out = runContainer(spec.image(), Limits.sample(), learnerFiles(spec, tests, true),
                    scriptFor(spec.language()));
            LearnerRun run = judge(spec.language(), spec.code(), tests,
                    tests.stream().map(t -> "").toList(), true, out);
            if (run.status() == ExecutionResult.Status.INTERNAL_ERROR) {
                return internalError(1, "the driver produced no result");
            }
            return combine(run, null, tests.size(), 0);
        } catch (RunnerFailure e) {
            return internalError(1, e.getMessage());
        }
    }

    private ExecutionResult grade(ExecutionSpec spec, boolean includeHidden) {
        if (learnerFiles(spec, List.of(), true) == null) {
            return internalError(spec.tests().size(), spec.language() + " is not supported by the Docker runner yet");
        }
        List<Integer> visible = new ArrayList<>();
        List<Integer> hidden = new ArrayList<>();
        for (int i = 0; i < spec.tests().size(); i++) {
            (spec.tests().get(i).hidden() ? hidden : visible).add(i);
        }
        // The expected-value container, the visible container and the hidden container do not depend on each
        // other: each gets only its own files, and the expected values are needed only when judging. They run
        // side by side, so a grade takes about as long as its slowest container, not the sum of all three.
        List<Future<?>> started = new ArrayList<>();
        try {
            Future<List<String>> expectedFuture = start(started, () -> expectedHashes(spec));
            Future<ContainerOutput> visibleFuture = visible.isEmpty() ? null
                    : start(started, () -> runLearnerContainer(spec, visible, true, Limits.sample()));
            Future<ContainerOutput> hiddenFuture = includeHidden && !hidden.isEmpty()
                    ? start(started, () -> runLearnerContainer(spec, hidden, false, spec.limits())) : null;

            List<String> expected = await(expectedFuture);
            LearnerRun visibleRun = visibleFuture == null ? null
                    : judgeFor(spec, visible, expected, true, await(visibleFuture));
            if (visibleRun != null && visibleRun.status() == ExecutionResult.Status.INTERNAL_ERROR) {
                return internalError(spec.tests().size(), "the driver produced no result");
            }
            boolean compileFailed = visibleRun != null && visibleRun.status() == ExecutionResult.Status.COMPILE_ERROR;
            LearnerRun hiddenRun = null;
            if (hiddenFuture != null && !compileFailed) {
                hiddenRun = judgeFor(spec, hidden, expected, false, await(hiddenFuture));
                if (hiddenRun.status() == ExecutionResult.Status.INTERNAL_ERROR) {
                    return internalError(spec.tests().size(), "the driver produced no result");
                }
            }
            return combine(visibleRun, hiddenRun, visible.size(), includeHidden ? hidden.size() : 0);
        } catch (RunnerFailure e) {
            return internalError(spec.tests().size(), e.getMessage());
        } finally {
            // A container whose result is no longer needed (compile error, failed expected run) is stopped.
            started.forEach(f -> f.cancel(true));
        }
    }

    /** Containers of one grade run on virtual threads: they only wait on a docker process. */
    private static final ExecutorService CONTAINER_THREADS = Executors.newVirtualThreadPerTaskExecutor();

    private static <T> Future<T> start(List<Future<?>> started, Callable<T> task) {
        Future<T> future = CONTAINER_THREADS.submit(task);
        started.add(future);
        return future;
    }

    private static <T> T await(Future<T> future) throws RunnerFailure {
        try {
            return future.get();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RunnerFailure("interrupted");
        } catch (ExecutionException e) {
            if (e.getCause() instanceof RunnerFailure failure) {
                throw failure;
            }
            throw new RunnerFailure("the run failed: " + e.getCause());
        }
    }

    /**
     * Grades a Spring submission. The container receives the learner's file and the requests only. The
     * expectations stay here, and the judge compares them with what the container reported.
     */
    @Override
    public ExecutionResult runSpring(SpringExecutionSpec spec) {
        int total = spec.requests().size();
        try {
            requireImage(spec.image());
            String fileName = SpringDriver.learnerFileName(spec.code());
            ContainerOutput out = runContainer(spec.image(), spec.limits(), SpringDriver.inputFiles(spec),
                    SpringDriver.script(fileName));
            if (out.timedOut()) {
                return new ExecutionResult(ExecutionResult.Status.TIMEOUT, true, 0, total, out.runtimeMs(), 0,
                        out.stdout(), out.stderr(), List.of());
            }
            return SpringJudge.judge(spec, out.exitCode(), out.stdout(), out.stderr(), out.runtimeMs());
        } catch (RunnerFailure e) {
            return new ExecutionResult(ExecutionResult.Status.INTERNAL_ERROR, false, 0, total, 0, 0, "",
                    e.getMessage(), List.of());
        }
    }

    /** Each SQL run starts a whole database server, so only a few may run at once. */
    private static final Semaphore SQL_SLOTS = new Semaphore(2);

    @Override
    public ExecutionResult runSql(SqlExecutionSpec spec) {
        int total = spec.tests().size();
        boolean acquired = false;
        try {
            acquired = SQL_SLOTS.tryAcquire(60, TimeUnit.SECONDS);
            if (!acquired) {
                throw new RunnerFailure("the SQL grader is busy");
            }
            requireImage(spec.image());
            ContainerOutput out = runContainer(spec.image(), spec.limits(),
                    Map.of(SqlServerScript.SETUP_FILE, spec.setup(), SqlServerScript.SOLUTION_FILE, spec.code(),
                            SqlServerScript.SCRIPT_FILE, SqlServerScript.script()),
                    SqlServerScript.script(), true);
            return SqlJudge.judge(spec, out.timedOut(), out.outputOverflow(), out.exitCode(), out.stdout(),
                    out.runtimeMs());
        } catch (RunnerFailure e) {
            return internalError(total, e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return internalError(total, "interrupted while waiting for the SQL grader");
        } finally {
            if (acquired) {
                SQL_SLOTS.release();
            }
        }
    }

    /** A missing image is a setup problem, reported as an internal error, never as a failed submission. */
    private void requireImage(String image) throws RunnerFailure {
        if (READY_IMAGES.contains(image)) {
            return;
        }
        try {
            Process process = new ProcessBuilder("docker", "image", "inspect", image)
                    .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                    .redirectError(ProcessBuilder.Redirect.DISCARD)
                    .start();
            if (!process.waitFor(20, TimeUnit.SECONDS) || process.exitValue() != 0) {
                throw new RunnerFailure("the grader image " + image + " is not on this machine. "
                        + "Build it with tools/spring-runner/build-images.ps1, or pull it with docker pull.");
            }
        } catch (IOException e) {
            throw new RunnerFailure("docker is not available: " + e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new RunnerFailure("interrupted while checking the grader image");
        }
        READY_IMAGES.add(image);
    }

    /**
     * Files for the learner's container, for the given tests only. Visible runs get the visible reporting;
     * hidden runs do not. Null when the runner has no driver for the language.
     */
    static Map<String, String> learnerFiles(ExecutionSpec spec, List<TestCase> tests, boolean visible) {
        return switch (spec.language()) {
            case JAVA -> Map.of(JavaDriver.SOLUTION_FILE, JavaDriver.solutionSource(spec.code()).text(),
                    JavaDriver.DRIVER_FILE, JavaDriver.learnerSource(spec.entryMethod(), tests, visible));
            case PYTHON -> Map.of(PythonDriver.SOLUTION_FILE, spec.code(),
                    PythonDriver.DRIVER_FILE, PythonDriver.learnerSource(spec.entryMethod(), tests, visible),
                    PythonDriver.CHECK_FILE, PythonDriver.CHECK_SOURCE);
            case SQL -> null;
        };
    }

    /** Files for the container that evaluates the expected values. No learner code goes in it. */
    static Map<String, String> expectedFiles(ExecutionSpec spec) {
        return switch (spec.language()) {
            case JAVA -> Map.of(JavaDriver.DRIVER_FILE, JavaDriver.expectedSource(spec));
            case PYTHON -> Map.of(PythonDriver.DRIVER_FILE, PythonDriver.expectedSource(spec));
            case SQL -> throw new IllegalStateException("no driver for " + spec.language());
        };
    }

    /**
     * Start-up flags that make a short-lived JVM cheaper. javac is a short compile, so it runs C1-only on the
     * serial collector, with the default class-data archive. These change speed only: the container's memory,
     * pids, network and filesystem limits are untouched.
     */
    static final String JAVAC = "javac -J-XX:TieredStopAtLevel=1 -J-XX:+UseSerialGC -J-Xshare:auto";
    /** The learner's program keeps full tiered compilation (a hot loop must not run slower), but starts on the serial collector. */
    static final String JAVA = "java -XX:+UseSerialGC -Xshare:auto";

    /** Copies the inputs into the work directory, compiles the learner's code, then runs the driver. */
    static String scriptFor(Language language) {
        return switch (language) {
            // The learner's file is compiled on its own, with no source path, so that compile messages can
            // never quote the driver and its test inputs.
            case JAVA -> copyInputs() + JAVAC + " -d . -sourcepath /nonexistent " + JavaDriver.SOLUTION_FILE
                    + " > compile.log 2>&1" + onCompileFailure("cat compile.log")
                    + JAVAC + " -d . -cp . " + JavaDriver.DRIVER_FILE + " > /dev/null 2>&1"
                    + onCompileFailure("echo " + ResultProtocol.SIGNATURE)
                    + JAVA + " -cp . Driver";
            case PYTHON -> copyInputs() + "python " + PythonDriver.CHECK_FILE + " > compile.log 2>&1"
                    + onCompileFailure("cat compile.log") + "python " + PythonDriver.DRIVER_FILE;
            case SQL -> throw new IllegalStateException("no driver for " + language);
        };
    }

    static String expectedScriptFor(ExecutionSpec spec) {
        return switch (spec.language()) {
            case JAVA -> copyInputs() + JAVAC + " -d . " + JavaDriver.DRIVER_FILE + " > compile.log 2>&1 && "
                    + JAVA + " -cp . Driver";
            case PYTHON -> copyInputs() + "python " + PythonDriver.DRIVER_FILE;
            case SQL -> throw new IllegalStateException("no driver for " + spec.language());
        };
    }

    static String copyInputs() {
        return "cp " + DockerCommand.INPUT_MOUNT + "/* " + DockerCommand.WORK_MOUNT + "/ && "
                + "cd " + DockerCommand.WORK_MOUNT + " && ";
    }

    static String onCompileFailure(String explain) {
        return " || { echo " + COMPILE_FAILED + "; " + explain + "; exit 3; } && ";
    }

    private List<String> expectedHashes(ExecutionSpec spec) throws RunnerFailure {
        List<String> key = new ArrayList<>(List.of(spec.language().name(), spec.image()));
        spec.tests().forEach(test -> key.add(test.expectedOutput()));
        List<String> cached = expectedCache.get(key);
        if (cached != null) {
            return cached;
        }
        ContainerOutput out = runContainer(spec.image(), spec.limits(), expectedFiles(spec), expectedScriptFor(spec));
        Map<Integer, String> found = ResultProtocol.hashes(out.stdout());
        if (out.timedOut() || out.exitCode() != 0 || found.size() != spec.tests().size()) {
            throw new RunnerFailure("could not evaluate the expected values (exit " + out.exitCode() + ")");
        }
        List<String> hashes = IntStream.range(0, spec.tests().size()).mapToObj(found::get).toList();
        expectedCache.put(List.copyOf(key), hashes);
        return hashes;
    }

    /** One container run of the learner's code for a set of tests (by position in the spec). */
    private ContainerOutput runLearnerContainer(ExecutionSpec spec, List<Integer> positions, boolean visible,
            Limits limits) throws RunnerFailure {
        List<TestCase> tests = positions.stream().map(spec.tests()::get).toList();
        return runContainer(spec.image(), limits, learnerFiles(spec, tests, visible), scriptFor(spec.language()));
    }

    private static LearnerRun judgeFor(ExecutionSpec spec, List<Integer> positions, List<String> expectedAll,
            boolean visible, ContainerOutput out) {
        List<TestCase> tests = positions.stream().map(spec.tests()::get).toList();
        List<String> expected = positions.stream().map(expectedAll::get).toList();
        return judge(spec.language(), spec.code(), tests, expected, visible, out);
    }

    /** Everything a learner run produced, judged. Package-private so it can be tested without Docker. */
    record LearnerRun(ExecutionResult.Status status, List<CompileIssue> issues, List<String> messages,
                      List<TestReport> reports, long runtimeMs) {
    }

    /**
     * Judges one learner run. Hidden reports keep only the outcome. Visible reports keep the value and error,
     * and their line numbers are the learner's own.
     */
    static LearnerRun judge(Language language, String code, List<TestCase> tests, List<String> expected,
            boolean visible, ContainerOutput out) {
        String stdout = out.stdout();
        if (!out.timedOut() && out.exitCode() == 3 && stdout.startsWith(COMPILE_FAILED)) {
            String log = stdout.substring(COMPILE_FAILED.length()).strip();
            List<CompileIssue> issues = List.of();
            List<String> messages = List.of(SIGNATURE_MISMATCH);
            if (!log.contains(ResultProtocol.SIGNATURE)) {
                issues = language == Language.JAVA
                        ? CompileDiagnostics.javac(log, JavaDriver.solutionSource(code), code)
                        : CompileDiagnostics.python(log, code);
                messages = CompileDiagnostics.messages(issues);
                if (messages.isEmpty()) {
                    messages = List.of("Your code did not compile.");
                }
            }
            return new LearnerRun(ExecutionResult.Status.COMPILE_ERROR, issues, messages,
                    notRun(tests, visible), 0);
        }
        boolean started = ResultProtocol.started(stdout);
        ResultProtocol.Parsed parsed = ResultProtocol.parse(stdout);
        if (started && parsed.noEntry()) {
            return new LearnerRun(ExecutionResult.Status.COMPILE_ERROR, List.of(), List.of(SIGNATURE_MISMATCH),
                    notRun(tests, visible), 0);
        }
        ExecutionResult.Status status;
        if (out.outputOverflow()) {
            status = ExecutionResult.Status.OUTPUT_LIMIT;
        } else if (out.timedOut()) {
            status = ExecutionResult.Status.TIMEOUT;
        } else if (out.exitCode() == 137) {
            // Docker sends SIGKILL when the memory limit is hit.
            status = ExecutionResult.Status.MEMORY_LIMIT;
        } else if (!started) {
            return new LearnerRun(ExecutionResult.Status.INTERNAL_ERROR, List.of(), List.of(), List.of(), 0);
        } else {
            status = ExecutionResult.Status.COMPLETED;
        }

        List<TestReport> reports = new ArrayList<>();
        for (int i = 0; i < tests.size(); i++) {
            String actual = parsed.hashes().get(i);
            TestReport.Outcome outcome;
            if (actual != null) {
                outcome = expected.get(i).equals(actual) ? TestReport.Outcome.PASSED
                        : TestReport.Outcome.WRONG_ANSWER;
            } else if (parsed.threw().contains(i)) {
                outcome = TestReport.Outcome.THREW_ERROR;
            } else if (out.timedOut() && !out.outputOverflow()) {
                outcome = TestReport.Outcome.TIMED_OUT;
            } else {
                outcome = TestReport.Outcome.DID_NOT_FINISH;
            }
            if (visible) {
                TestCase test = tests.get(i);
                ResultProtocol.ErrorReport error = parsed.errors().get(i);
                reports.add(TestReport.visible(i + 1, outcome, test.input(), test.expectedOutput(),
                        parsed.values().get(i), error == null ? null : error.type(),
                        error == null ? null : error.message(), error == null ? 0 : error.line()));
            } else {
                reports.add(TestReport.hidden(i + 1, outcome));
            }
        }
        return new LearnerRun(status, List.of(), List.of(), reports, out.runtimeMs());
    }

    /** Reports for tests that were not run, after a compile error. */
    private static List<TestReport> notRun(List<TestCase> tests, boolean visible) {
        List<TestReport> reports = new ArrayList<>();
        for (int i = 0; i < tests.size(); i++) {
            reports.add(visible ? TestReport.visible(i + 1, TestReport.Outcome.DID_NOT_FINISH,
                    tests.get(i).input(), tests.get(i).expectedOutput(), null, null, null, 0)
                    : TestReport.hidden(i + 1, TestReport.Outcome.DID_NOT_FINISH));
        }
        return reports;
    }

    /** Combines the visible and hidden runs. The most serious status wins. */
    private static ExecutionResult combine(LearnerRun visible, LearnerRun hidden, int visibleCount, int hiddenCount) {
        List<TestReport> reports = new ArrayList<>();
        if (visible != null) {
            reports.addAll(visible.reports());
        }
        if (hidden != null) {
            reports.addAll(hidden.reports());
        } else if (hiddenCount > 0) {
            for (int i = 0; i < hiddenCount; i++) {
                reports.add(TestReport.hidden(i + 1, TestReport.Outcome.DID_NOT_FINISH));
            }
        }
        ExecutionResult.Status status = ExecutionResult.Status.COMPLETED;
        LearnerRun compiled = null;
        for (LearnerRun run : java.util.Arrays.asList(visible, hidden)) {
            if (run == null) {
                continue;
            }
            if (severity(run.status()) > severity(status)) {
                status = run.status();
            }
            if (compiled == null && run.status() == ExecutionResult.Status.COMPILE_ERROR) {
                compiled = run;
            }
        }
        int passed = (int) reports.stream().filter(r -> r.outcome() == TestReport.Outcome.PASSED).count();
        long runtime = (visible == null ? 0 : visible.runtimeMs()) + (hidden == null ? 0 : hidden.runtimeMs());
        List<CompileIssue> issues = compiled == null ? List.of() : compiled.issues();
        List<String> messages = compiled == null ? List.of() : compiled.messages();
        return new ExecutionResult(status, status != ExecutionResult.Status.COMPILE_ERROR, passed,
                reports.size() - passed, runtime, 0, "", "", messages, issues, reports);
    }

    private static int severity(ExecutionResult.Status status) {
        return switch (status) {
            case COMPLETED -> 0;
            case OUTPUT_LIMIT -> 1;
            case MEMORY_LIMIT -> 2;
            case TIMEOUT -> 3;
            case COMPILE_ERROR -> 4;
            case INTERNAL_ERROR -> 5;
        };
    }

    private ContainerOutput runContainer(String image, Limits limits, Map<String, String> files, String script)
            throws RunnerFailure {
        return runContainer(image, limits, files, script, false);
    }

    private ContainerOutput runContainer(String image, Limits limits, Map<String, String> files, String script,
            boolean sqlServer) throws RunnerFailure {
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
                return execute(image, limits, dir, script, sqlServer);
            } finally {
                deleteRecursively(dir);
            }
        } catch (IOException e) {
            throw new RunnerFailure("could not prepare the run: " + e.getMessage());
        }
    }

    private ContainerOutput execute(String image, Limits limits, Path dir, String script, boolean sqlServer)
            throws RunnerFailure {
        String name = "cm-" + UUID.randomUUID();
        ProcessBuilder builder = new ProcessBuilder(sqlServer
                ? DockerCommand.buildSql(name, image, dir, limits)
                : DockerCommand.build(name, image, dir, limits, script));
        if (sqlServer) {
            // A password used by this run only. The prefix satisfies SQL Server's complexity rule.
            builder.environment().put(DockerCommand.SA_PASSWORD_VARIABLE, "Sa1!" + UUID.randomUUID());
        }
        Process process;
        try {
            process = builder.redirectErrorStream(false).start();
        } catch (IOException e) {
            throw new RunnerFailure("docker is not available: " + e.getMessage());
        }

        long started = System.nanoTime();
        Duration limit = limits.wallTime().plus(GRACE);
        int maxBytes = Math.toIntExact(limits.maxOutputKb() * 1024L);
        AtomicBoolean overflow = new AtomicBoolean();
        // Read both streams in their own threads. Reading them on this thread would block until the
        // container exits, so a container that never exits would never reach the timeout below. Output past
        // the limit is discarded but still read, so the program is not blocked and reports OUTPUT_LIMIT.
        FutureTask<String> stdoutTask = new FutureTask<>(
                () -> readCapped(process.getInputStream(), maxBytes, overflow));
        FutureTask<String> stderrTask = new FutureTask<>(
                () -> readCapped(process.getErrorStream(), maxBytes, overflow));
        Thread.startVirtualThread(stdoutTask);
        Thread.startVirtualThread(stderrTask);
        try {
            if (!process.waitFor(limit.toMillis(), TimeUnit.MILLISECONDS)) {
                // Killing the docker CLI does not always stop the container, so ask Docker to remove it too.
                process.destroyForcibly();
                killContainer(name);
                return new ContainerOutput(true, -1, "", "", (System.nanoTime() - started) / 1_000_000,
                        overflow.get());
            }
            String stdout = stdoutTask.get(GRACE.toMillis(), TimeUnit.MILLISECONDS);
            String stderr = stderrTask.get(GRACE.toMillis(), TimeUnit.MILLISECONDS);
            return new ContainerOutput(false, process.exitValue(), stdout, stderr,
                    (System.nanoTime() - started) / 1_000_000, overflow.get());
        } catch (InterruptedException e) {
            // Cancelled (or the request was). Stop the container too, before restoring the interrupt flag.
            process.destroyForcibly();
            killContainer(name);
            Thread.currentThread().interrupt();
            throw new RunnerFailure("interrupted");
        } catch (ExecutionException | TimeoutException e) {
            process.destroyForcibly();
            throw new RunnerFailure("could not read output: " + e.getMessage());
        }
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

    private static String readCapped(InputStream in, int maxBytes, AtomicBoolean overflow) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) != -1) {
            int room = maxBytes - out.size();
            if (n > room) {
                overflow.set(true);
            }
            if (room > 0) {
                out.write(buf, 0, Math.min(n, room));
            }
        }
        return out.toString(StandardCharsets.UTF_8);
    }

    private static ExecutionResult internalError(int total, String message) {
        return new ExecutionResult(ExecutionResult.Status.INTERNAL_ERROR, false, 0, total, 0, 0, "", message,
                List.of());
    }

    /** Raw facts about one container run. */
    record ContainerOutput(boolean timedOut, int exitCode, String stdout, String stderr, long runtimeMs,
                           boolean outputOverflow) {
    }

    /** The run could not be carried out, which says nothing about the learner's code. */
    static final class RunnerFailure extends Exception {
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
