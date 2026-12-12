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

    /** The user the SQL Server image is built to run as. */
    private static final String MSSQL_USER = "10001:10001";
    /** Name of the variable that carries the administrator password. Its value is not on the command line. */
    static final String SA_PASSWORD_VARIABLE = "MSSQL_SA_PASSWORD";

    /**
     * The command for a SQL Server run. It keeps the same isolation as other runs (no network, read-only root,
     * not root, no new privileges) with three differences the server needs: the NET_BIND_SERVICE capability,
     * without which its binary cannot be executed, writable memory-backed data directories, and higher limits.
     */
    static List<String> buildSql(String containerName, String image, Path inputDir, Limits limits) {
        List<String> args = new ArrayList<>(List.of("docker", "run", "--rm", "--name", containerName,
                "--network", "none",
                "--memory", limits.memoryMb() + "m",
                "--memory-swap", limits.memoryMb() + "m",
                "--cpus", String.valueOf(limits.cpus()),
                "--pids-limit", String.valueOf(limits.maxProcesses()),
                "--cap-drop", "ALL",
                "--cap-add", "NET_BIND_SERVICE",
                "--security-opt", "no-new-privileges",
                "--read-only",
                "--tmpfs", WORK_MOUNT + ":rw,size=16m,uid=10001,gid=10001",
                "--tmpfs", "/var/opt/mssql:rw,size=512m,uid=10001,gid=10001",
                "--tmpfs", "/tmp:rw,size=64m",
                "--user", MSSQL_USER,
                "--workdir", WORK_MOUNT,
                "-e", "ACCEPT_EULA=Y",
                // Express may be used in production; the Developer edition may not.
                "-e", "MSSQL_PID=Express",
                "-e", "MSSQL_MEMORY_LIMIT_MB=" + (limits.memoryMb() * 3 / 4),
                "-e", SA_PASSWORD_VARIABLE,
                "-v", inputDir.toAbsolutePath() + ":" + INPUT_MOUNT + ":ro",
                "--entrypoint", "sh",
                image,
                // The script is a file because it holds quotes, which Windows mangles in a command argument.
                INPUT_MOUNT + "/" + SqlServerScript.SCRIPT_FILE));
        return args;
    }
}
