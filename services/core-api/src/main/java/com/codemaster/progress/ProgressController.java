package com.codemaster.progress;

import java.security.Principal;
import java.time.DateTimeException;
import java.time.ZoneId;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** GET /api/v1/progress for the signed-in learner (design section 9A.5). */
@RestController
@RequestMapping("/api/v1/progress")
public class ProgressController {

    private final ProgressService service;

    public ProgressController(ProgressService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<ProgressDashboard> dashboard(
            Principal principal,
            @RequestHeader(value = "X-Time-Zone", defaultValue = "UTC") String timeZone) {
        ZoneId zone;
        try {
            zone = ZoneId.of(timeZone);
        } catch (DateTimeException e) {
            return ResponseEntity.badRequest().build();
        }
        return ResponseEntity.ok(service.dashboardFor(principal.getName(), zone));
    }
}
