package com.codemaster.runner;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Files and script for a Spring grading run. The container gets the learner's file and requests.json, and
 * nothing else from the item. The driver class {@value #DRIVER_CLASS} is part of the runner image, which is
 * built from tools/spring-runner, so the container never receives a driver generated per item.
 */
final class SpringDriver {

    static final String DRIVER_CLASS = "com.codemaster.cmdriver.CmSpringDriver";
    static final String REQUESTS_FILE = "requests.json";
    /** Default name for a learner file with no public top-level type. */
    static final String DEFAULT_FILE = "Learner.java";

    /** Harness classes first, so a learner cannot replace them by declaring classes with the same names. */
    static final String HARNESS_DIR = "/opt/spring/harness";
    static final String LIBRARY_PATH = "/opt/spring/lib/*";
    static final String COMPILE_CLASSPATH = HARNESS_DIR + ":" + LIBRARY_PATH;
    static final String RUN_CLASSPATH = COMPILE_CLASSPATH + ":" + DockerCommand.WORK_MOUNT + "/classes";

    /** Heap is capped so the JVM fits the 512 MB container limit with room for metaspace and threads. */
    static final String JVM_OPTIONS = "-Xmx256m -XX:+UseSerialGC -XX:TieredStopAtLevel=1 "
            + "-Dlogging.level.root=OFF -Dspring.main.banner-mode=off";

    /** A public top-level type at the start of a line, optionally after annotations. */
    private static final Pattern PUBLIC_TYPE = Pattern.compile(
            "(?m)^(?:@[\\w.]+(?:\\([^)\\n]*\\))?\\s+)*public\\s+(?:(?:final|abstract|sealed|non-sealed|static)\\s+)*"
                    + "(?:class|interface|record|enum)\\s+([A-Za-z_]\\w*)");

    private static final ObjectMapper JSON = new ObjectMapper();

    private SpringDriver() {
    }

    /**
     * javac requires a public top-level type to live in a file of the same name, so the learner's file is
     * named after its public type. A file with no public type is named Learner.java.
     */
    static String learnerFileName(String code) {
        Matcher m = PUBLIC_TYPE.matcher(code);
        return m.find() ? m.group(1) + ".java" : DEFAULT_FILE;
    }

    /** Files copied into the container's input mount: the learner's file and the requests. */
    static Map<String, String> inputFiles(SpringExecutionSpec spec) {
        Map<String, String> files = new LinkedHashMap<>();
        files.put(learnerFileName(spec.code()), spec.code());
        files.put(REQUESTS_FILE, requestsJson(spec.requests()));
        return files;
    }

    static String requestsJson(List<HttpRequest> requests) {
        List<Map<String, String>> out = new ArrayList<>();
        for (HttpRequest r : requests) {
            Map<String, String> item = new LinkedHashMap<>();
            item.put("method", r.method());
            item.put("path", r.path());
            if (r.authorization() != null) {
                item.put("authorization", r.authorization());
            }
            if (r.body() != null) {
                item.put("body", r.body());
            }
            out.add(item);
        }
        try {
            return JSON.writeValueAsString(out);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("could not write the requests", e);
        }
    }

    /**
     * Copies the inputs, compiles the learner's file with javac -parameters (as the Spring Boot Maven parent
     * does for the validator), then runs the driver. Compile errors come from the learner's file only.
     */
    static String script(String fileName) {
        return ProcessContainerRunner.copyInputs()
                + "mkdir classes && javac -encoding UTF-8 -parameters --release 21 -d classes -cp '"
                + COMPILE_CLASSPATH + "' -sourcepath /nonexistent " + fileName + " > compile.log 2>&1"
                + ProcessContainerRunner.onCompileFailure("cat compile.log")
                + "java " + JVM_OPTIONS + " -cp '" + RUN_CLASSPATH + "' " + DRIVER_CLASS;
    }
}
