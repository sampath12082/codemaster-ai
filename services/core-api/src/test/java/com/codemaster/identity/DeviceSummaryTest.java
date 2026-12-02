package com.codemaster.identity;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class DeviceSummaryTest {

    @Test
    void namesTheBrowserAndSystem() {
        assertThat(DeviceSummary.of("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"))
                .isEqualTo("Chrome on Windows");
        assertThat(DeviceSummary.of("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0"))
                .isEqualTo("Edge on Windows");
        assertThat(DeviceSummary.of("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15"))
                .isEqualTo("Safari on macOS");
        assertThat(DeviceSummary.of("Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0"))
                .isEqualTo("Firefox on Linux");
        assertThat(DeviceSummary.of("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"))
                .isEqualTo("Chrome on Android");
        assertThat(DeviceSummary.of("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"))
                .isEqualTo("Safari on iOS");
    }

    @Test
    void unknownOrMissingAgentsGetAPlainLabel() {
        assertThat(DeviceSummary.of(null)).isEqualTo("Unknown device");
        assertThat(DeviceSummary.of("  ")).isEqualTo("Unknown device");
        assertThat(DeviceSummary.of("curl/8.5.0")).isEqualTo("Unknown device");
        assertThat(DeviceSummary.of("x".repeat(5000))).hasSizeLessThan(40);
    }
}
