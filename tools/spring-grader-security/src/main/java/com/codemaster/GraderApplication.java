package com.codemaster;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** Minimal application that component-scans the packages learner solutions are placed in. */
@SpringBootApplication
public class GraderApplication {

    public static void main(String[] args) {
        SpringApplication.run(GraderApplication.class, args);
    }
}
