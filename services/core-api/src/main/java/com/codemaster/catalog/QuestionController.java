package com.codemaster.catalog;

import java.util.Arrays;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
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

    /** The full list, with statements and options. Kept for existing callers; the web app uses the summaries. */
    @GetMapping
    public List<QuestionView> list() {
        return catalog.listForLearner();
    }

    /**
     * The light list for cards, filters, the sidebar, the interview pool and progress: no statements, examples,
     * options or links. Revalidated on every request (no-cache), answered 304 when the learner already has it.
     */
    @GetMapping("/summaries")
    public ResponseEntity<byte[]> summaries(
            @RequestHeader(name = HttpHeaders.IF_NONE_MATCH, required = false) String ifNoneMatch) {
        String etag = catalog.summariesEtag();
        if (matches(ifNoneMatch, etag)) {
            return ResponseEntity.status(HttpStatus.NOT_MODIFIED).eTag(etag).cacheControl(CacheControl.noCache()).build();
        }
        return ResponseEntity.ok()
                .eTag(etag)
                .cacheControl(CacheControl.noCache())
                .contentType(MediaType.APPLICATION_JSON)
                .body(catalog.summariesJson());
    }

    @GetMapping("/{id}")
    public ResponseEntity<QuestionView> get(@PathVariable String id) {
        return catalog.findForLearner(id).map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.notFound().build());
    }

    // Weak comparison (RFC 9110): W/ prefixes are ignored, and "*" matches any current representation.
    static boolean matches(String ifNoneMatch, String etag) {
        if (ifNoneMatch == null || ifNoneMatch.isBlank()) {
            return false;
        }
        String current = weak(etag);
        return Arrays.stream(ifNoneMatch.split(","))
                .map(String::trim)
                .anyMatch(candidate -> candidate.equals("*") || weak(candidate).equals(current));
    }

    private static String weak(String tag) {
        return tag.startsWith("W/") ? tag.substring(2) : tag;
    }
}
