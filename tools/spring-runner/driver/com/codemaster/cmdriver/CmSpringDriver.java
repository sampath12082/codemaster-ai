package com.codemaster.cmdriver;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.TestContextManager;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

/**
 * Runs the learner's Spring code against the requests in requests.json and prints what the app answered.
 *
 * <p>This class is part of the runner image and is loaded before any learner class. It holds no expected
 * values and never compares anything: the server compares the printed status and body with the expected
 * ones. Each request is printed as one line {@code CM-RESULT index status base64(body)}; a request that
 * throws prints no line, which the server counts as a failure.
 *
 * <p>Built into the image by tools/spring-runner/Dockerfile. Never copy it into a learner's container.
 */
@SpringBootTest(classes = com.codemaster.GraderApplication.class)
@AutoConfigureMockMvc
public class CmSpringDriver {

    static final String START = "CM-START";
    static final String RESULT = "CM-RESULT";
    static final String BOOT_FAILED = "CM-BOOT-FAILED";
    static final String REQUESTS_FILE = "requests.json";

    @Autowired
    MockMvc mvc;

    public static void main(String[] args) throws Exception {
        System.out.println(START);
        System.out.flush();
        List<Map<String, String>> requests = new ObjectMapper()
                .readValue(new File(REQUESTS_FILE), new TypeReference<List<Map<String, String>>>() { });

        CmSpringDriver driver = new CmSpringDriver();
        try {
            // The same bootstrap that @SpringBootTest and @AutoConfigureMockMvc use in the content validator.
            new TestContextManager(CmSpringDriver.class).prepareTestInstance(driver);
        } catch (Throwable t) {
            System.out.println(BOOT_FAILED);
            System.out.flush();
            System.exit(5);
        }

        for (int i = 0; i < requests.size(); i++) {
            try {
                MockHttpServletResponse response = driver.perform(requests.get(i));
                String body = response.getContentAsString(StandardCharsets.UTF_8);
                System.out.println(RESULT + " " + i + " " + response.getStatus() + " "
                        + Base64.getEncoder().encodeToString(body.getBytes(StandardCharsets.UTF_8)));
                System.out.flush();
            } catch (Throwable t) {
                // No line for this request, so the server counts it as failed. The reason goes to stderr.
                System.err.println("request " + i + " failed: " + t);
            }
        }
        System.out.flush();
        System.exit(0);
    }

    private MockHttpServletResponse perform(Map<String, String> request) throws Exception {
        MockHttpServletRequestBuilder builder =
                MockMvcRequestBuilders.request(HttpMethod.valueOf(request.get("method")), request.get("path"));
        if (request.get("authorization") != null) {
            builder.header(HttpHeaders.AUTHORIZATION, request.get("authorization"));
        }
        if (request.get("body") != null) {
            builder.contentType(MediaType.APPLICATION_JSON).content(request.get("body"));
        }
        return mvc.perform(builder).andReturn().getResponse();
    }
}
