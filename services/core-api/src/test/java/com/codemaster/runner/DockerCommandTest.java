package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;

class DockerCommandTest {

    private final List<String> args = DockerCommand.build("cm-test", "eclipse-temurin:21", Path.of("/tmp/in"),
            Limits.hidden(), "java -cp . Driver");

    @Test
    void networkIsDisabled() {
        assertThat(pair("--network")).isEqualTo("none");
    }

    @Test
    void memoryAndSwapAreCapped() {
        assertThat(pair("--memory")).isEqualTo("512m");
        assertThat(pair("--memory-swap")).isEqualTo("512m");
    }

    @Test
    void cpuAndProcessLimitsAreSet() {
        assertThat(pair("--cpus")).isEqualTo("1.0");
        assertThat(pair("--pids-limit")).isEqualTo("64");
    }

    @Test
    void privilegesAreDropped() {
        assertThat(pair("--cap-drop")).isEqualTo("ALL");
        assertThat(pair("--security-opt")).isEqualTo("no-new-privileges");
        assertThat(pair("--user")).isEqualTo("65534:65534");
    }

    @Test
    void rootFilesystemIsReadOnlyWithAWritableScratchArea() {
        assertThat(args).contains("--read-only");
        assertThat(pair("--tmpfs")).startsWith("/work:rw,size=64m");
    }

    @Test
    void sourceMountIsReadOnly() {
        assertThat(pair("-v")).endsWith(":/input:ro");
    }

    @Test
    void containerIsRemovedAfterRunAndTheScriptIsLast() {
        assertThat(args).contains("--rm");
        assertThat(args.subList(args.size() - 3, args.size()))
                .containsExactly("sh", "-c", "java -cp . Driver");
    }

    @Test
    void neverUsesPrivilegedMode() {
        assertThat(args).doesNotContain("--privileged", "--network=host", "host");
    }

    private String pair(String flag) {
        int i = args.indexOf(flag);
        assertThat(i).as("flag %s present", flag).isGreaterThanOrEqualTo(0);
        return args.get(i + 1);
    }
}
