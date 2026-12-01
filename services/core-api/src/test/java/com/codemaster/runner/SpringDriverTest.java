package com.codemaster.runner;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class SpringDriverTest {

    @Test
    void learnerFileIsNamedAfterItsPublicType() {
        assertThat(SpringDriver.learnerFileName("package com.codemaster.catalog;\n\npublic class Foo {}"))
                .isEqualTo("Foo.java");
        assertThat(SpringDriver.learnerFileName("package x;\n@RestController public class Bar {}"))
                .isEqualTo("Bar.java");
        assertThat(SpringDriver.learnerFileName("package x;\npublic final record Baz(int a) {}"))
                .isEqualTo("Baz.java");
    }

    @Test
    void aFileWithoutAPublicTypeGetsTheDefaultName() {
        assertThat(SpringDriver.learnerFileName("package x;\nclass Quiet {}")).isEqualTo(SpringDriver.DEFAULT_FILE);
    }

    @Test
    void theContainerGetsTheLearnerFileAndTheRequestsOnly() {
        String code = "package com.codemaster.catalog;\npublic class Foo {}";
        SpringExecutionSpec spec = new SpringExecutionSpec("img", code,
                List.of(new HttpRequest("GET", "/api/v1/questions/1", "Bearer t.o.k", null)),
                List.of(new HttpExpectation(200, Map.of("title", "Two Sum"))), Limits.spring());

        Map<String, String> files = SpringDriver.inputFiles(spec);

        assertThat(files).containsOnlyKeys("Foo.java", SpringDriver.REQUESTS_FILE);
        assertThat(files).noneSatisfy((name, text) -> assertThat(text).contains("Two Sum"));
    }

    @Test
    void requestsAreWrittenAsJsonWithOnlyTheFieldsTheContainerNeeds() throws Exception {
        String json = SpringDriver.requestsJson(List.of(
                new HttpRequest("POST", "/api/v1/notes", "Basic YWRtaW46eA==", "{\"title\":\"x\"}"),
                new HttpRequest("GET", "/api/v1/me", null, null)));

        List<Map<String, String>> parsed = new ObjectMapper().readValue(json,
                new TypeReference<List<Map<String, String>>>() { });
        assertThat(parsed.get(0)).containsOnlyKeys("method", "path", "authorization", "body");
        assertThat(parsed.get(0)).containsEntry("authorization", "Basic YWRtaW46eA==");
        assertThat(parsed.get(1)).containsOnlyKeys("method", "path");
    }

    @Test
    void theScriptCompilesTheLearnerFileLikeTheValidatorAndRunsTheSharedDriver() {
        String script = SpringDriver.script("Foo.java");

        assertThat(script).contains("javac -encoding UTF-8 -parameters --release 21")
                .contains("Foo.java")
                .contains("exit 3")
                .contains("java -Xmx256m")
                .endsWith(SpringDriver.DRIVER_CLASS);
    }

    @Test
    void harnessClassesComeBeforeLearnerClassesOnTheClasspath() {
        assertThat(SpringDriver.RUN_CLASSPATH).startsWith(SpringDriver.HARNESS_DIR + ":");
        assertThat(SpringDriver.RUN_CLASSPATH).endsWith("/work/classes");
    }
}
