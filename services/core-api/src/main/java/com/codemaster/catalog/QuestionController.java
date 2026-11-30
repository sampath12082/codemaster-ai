package com.codemaster.catalog;

import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Question catalog for signed-in learners. Hidden tests and reference solutions are never returned. */
@RestController
@RequestMapping("/api/v1/questions")
public class QuestionController {

    private final QuestionCatalog catalog;

    public QuestionController(QuestionCatalog catalog) {
        this.catalog = catalog;
    }

    @GetMapping
    public List<QuestionView> list() {
        return catalog.list();
    }

    @GetMapping("/{id}")
    public ResponseEntity<QuestionView> get(@PathVariable String id) {
        return catalog.find(id).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.notFound().build());
    }
}
