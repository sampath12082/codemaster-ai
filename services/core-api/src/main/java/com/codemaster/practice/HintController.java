package com.codemaster.practice;

import java.security.Principal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Released hints for a learner on one question. */
@RestController
@RequestMapping("/api/v1/questions/{id}/hints")
public class HintController {

    private final HintService hints;

    public HintController(HintService hints) {
        this.hints = hints;
    }

    @GetMapping
    public HintService.HintState get(@PathVariable String id, Principal principal) {
        return hints.hintsFor(principal.getName(), id);
    }
}
