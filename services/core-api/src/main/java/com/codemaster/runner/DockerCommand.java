package com.codemaster.runner;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/**
 * Builds the {@code docker run} argument list for one execution. Pure, so the security flags can
 * be unit-tested without Docker (design section 7).
 */
final class DockerCommand {

    /** Mount point of the learner's source files inside the container (read-only). */
    static final String INPUT_MOUNT = "/input";
    /** Writable scratch space for compilation, backed by memory and discarded with the container. */
    static final String WORK_MOUNT = "/work";

    private DockerCommand() {
    }

    static List<String> build(String containerName, String image, Path inputDir, Limits limits, String script) {
        List<String> args = new ArrayList<>();
        args.add("docker");
        args.add("run");
        args.add("--rm");
        args.add("--name");
        args.add(containerName);
        args.add("--network");
        args.add("none");
        args.add("--memory");
        args.add(limits.memoryMb() + "m");
        args.add("--memory-swap");
        args.add(limits.memoryMb() + "m");
        args.add("--cpus");
        args.add(String.valueOf(limits.cpus()));
        args.add("--pids-limit");
        args.add(String.valueOf(limits.maxProcesses()));
        args.add("--cap-drop");
        args.add("ALL");
        args.add("--security-opt");
        args.add("no-new-privileges");
        args.add("--read-only");
        args.add("--tmpfs");
        args.add(WORK_MOUNT + ":rw,size=64m,uid=65534,gid=65534");
        args.add("--user");
        args.add("65534:65534");
        args.add("--workdir");
        args.add(WORK_MOUNT);
        args.add("-v");
        args.add(inputDir.toAbsolutePath() + ":" + INPUT_MOUNT + ":ro");
        args.add(image);
        args.add("sh");
        args.add("-c");
        args.add(script);
        return args;
    }
}
