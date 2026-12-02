package com.codemaster.resume;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.net.ServerSocket;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class ResumeSecurityPipelineTest {

    private final ResumeSecurityPipeline pipeline = new ResumeSecurityPipeline(new SignatureMalwareScanner());

    private void accepts(byte[] data, FileKind kind) {
        assertThatCode(() -> pipeline.check(data, kind)).doesNotThrowAnyException();
    }

    private void rejects(byte[] data, FileKind kind, String reasonPart) {
        assertThatThrownBy(() -> pipeline.check(data, kind))
                .isInstanceOf(ScanRejectedException.class)
                .hasMessageContaining(reasonPart);
    }

    // ---- genuine files pass ----

    @Test
    void a_genuine_pdf_resume_passes() {
        accepts(ResumeFixtures.validPdf(), FileKind.PDF);
    }

    @Test
    void a_genuine_docx_resume_passes() {
        accepts(ResumeFixtures.validDocx(), FileKind.DOCX);
    }

    // ---- magic bytes ----

    @Test
    void an_executable_renamed_to_pdf_is_rejected_by_its_bytes() {
        rejects(ResumeFixtures.fakeExecutable(), FileKind.PDF, "not a real PDF");
    }

    @Test
    void a_shell_script_renamed_to_docx_is_rejected_by_its_bytes() {
        rejects(ResumeFixtures.shellScript(), FileKind.DOCX, "not a real DOCX");
    }

    @Test
    void a_pdf_renamed_to_docx_and_a_docx_renamed_to_pdf_are_both_rejected() {
        rejects(ResumeFixtures.validPdf(), FileKind.DOCX, "not a real DOCX");
        rejects(ResumeFixtures.validDocx(), FileKind.PDF, "not a real PDF");
    }

    @Test
    void a_zip_that_is_not_a_word_document_is_rejected() {
        Map<String, byte[]> remove = new java.util.HashMap<>();
        remove.put("word/document.xml", null);
        byte[] plainZip = ResumeFixtures.rezip(ResumeFixtures.validDocx(),
                remove, Map.of("notes.txt", "hello".getBytes(StandardCharsets.UTF_8)));
        rejects(plainZip, FileKind.DOCX, "no Word document part");
    }

    @Test
    void a_pdf_header_followed_by_garbage_is_not_a_readable_pdf() {
        rejects("%PDF-1.7\nthis is not a pdf".getBytes(StandardCharsets.UTF_8), FileKind.PDF, "not a readable PDF");
    }

    // ---- PDF active content ----

    @ParameterizedTest
    @ValueSource(strings = {"JavaScript", "JS", "Launch", "EmbeddedFile", "OpenAction", "AA"})
    void a_pdf_with_a_forbidden_name_as_a_key_is_rejected(String name) {
        byte[] pdf = ResumeFixtures.pdfWithCatalogEntry(name, ResumeFixtures.dictWithAction("GoTo"));
        rejects(pdf, FileKind.PDF, "/" + name);
    }

    @ParameterizedTest
    @ValueSource(strings = {"JavaScript", "Launch"})
    void a_pdf_with_a_forbidden_action_type_is_rejected(String actionType) {
        byte[] pdf = ResumeFixtures.pdfWithCatalogEntry("Harmless", ResumeFixtures.dictWithAction(actionType));
        rejects(pdf, FileKind.PDF, "/" + actionType);
    }

    @Test
    void a_pdf_with_javascript_inside_a_compressed_object_stream_is_rejected() {
        // PDFBox 3 writes object streams, so this name is not visible in the raw bytes at all.
        byte[] pdf = ResumeFixtures.pdfWithCatalogEntry("OpenAction", ResumeFixtures.dictWithAction("JavaScript"));
        assertThat(new String(pdf, StandardCharsets.ISO_8859_1)).doesNotContain("/JavaScript");
        rejects(pdf, FileKind.PDF, "active content");
    }

    @Test
    void a_pdf_with_an_obfuscated_javascript_name_is_rejected() {
        byte[] pdf = ("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R/OpenA#63tion 3 0 R>>endobj\n"
                + "2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\n3 0 obj<</S/Java#53cript/JS(app.alert(1))>>endobj\n"
                + "trailer<</Root 1 0 R>>\n%%EOF").getBytes(StandardCharsets.ISO_8859_1);
        rejects(pdf, FileKind.PDF, "active content");
    }

    @Test
    void an_encrypted_pdf_is_rejected_because_it_cannot_be_inspected() throws IOException {
        byte[] pdf = ResumeFixtures.pdf(ResumeFixtures.RESUME_LINES, doc -> {
            try {
                var policy = new org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy("owner", "user",
                        new org.apache.pdfbox.pdmodel.encryption.AccessPermission());
                policy.setEncryptionKeyLength(128);
                doc.protect(policy);
            } catch (IOException e) {
                throw new java.io.UncheckedIOException(e);
            }
        });
        rejects(pdf, FileKind.PDF, "Encrypted PDFs");
    }

    // ---- DOCX macros, external relationships, XXE, archive tricks ----

    @Test
    void a_docm_renamed_to_docx_is_rejected() {
        rejects(ResumeFixtures.docmRenamedToDocx(), FileKind.DOCX, "VBA macro");
    }

    @Test
    void a_vba_project_inside_an_otherwise_plain_docx_is_rejected() {
        rejects(ResumeFixtures.docxWithEntry("word/vbaProject.bin", new byte[] {1, 2, 3}), FileKind.DOCX, "VBA macro");
    }

    @Test
    void a_macro_enabled_content_type_alone_is_rejected() {
        byte[] base = ResumeFixtures.validDocx();
        String types = new String(ResumeFixtures.entry(base, "[Content_Types].xml"), StandardCharsets.UTF_8)
                .replace("wordprocessingml.document.main+xml", "ms-word.document.macroEnabled.main+xml");
        rejects(ResumeFixtures.rezip(base, Map.of("[Content_Types].xml", types.getBytes(StandardCharsets.UTF_8)), Map.of()),
                FileKind.DOCX, "macro-enabled");
    }

    @Test
    void a_docx_with_an_external_relationship_is_rejected() {
        rejects(ResumeFixtures.docxWithExternalRelationship(), FileKind.DOCX, "external relationship");
    }

    @Test
    void a_docx_with_a_doctype_entity_declaration_is_rejected() {
        rejects(ResumeFixtures.docxWithXxe(), FileKind.DOCX, "DOCTYPE");
    }

    @Test
    void embedded_ole_and_activex_parts_are_rejected() {
        rejects(ResumeFixtures.docxWithEntry("word/embeddings/oleObject1.bin", new byte[] {1}), FileKind.DOCX, "embedded objects");
        rejects(ResumeFixtures.docxWithEntry("word/activeX/activeX1.xml", "<a/>".getBytes(StandardCharsets.UTF_8)),
                FileKind.DOCX, "embedded objects");
    }

    @Test
    void a_zip_slip_entry_name_is_rejected() {
        rejects(ResumeFixtures.docxWithEntry("../../evil.txt", new byte[] {1}), FileKind.DOCX, "unsafe part name");
    }

    @Test
    void a_zip_bomb_is_stopped_before_it_is_fully_expanded() {
        byte[] huge = new byte[(int) DocxSecurityScanner.MAX_ENTRY_BYTES + 1024];
        byte[] bomb = ResumeFixtures.docxWithEntry("word/media/bomb.bin", huge);
        assertThat(bomb.length).isLessThan(1_000_000);
        rejects(bomb, FileKind.DOCX, "unreasonable size");
    }

    // ---- malware ----

    @Test
    void the_eicar_string_is_detected_by_the_signature_scanner() {
        MalwareScannerService.Result result = new SignatureMalwareScanner().scan(SignatureMalwareScanner.eicarBytes());
        assertThat(result.clean()).isFalse();
        assertThat(result.signature()).isEqualTo("Eicar-Test-Signature");
        assertThat(new SignatureMalwareScanner().scan(ResumeFixtures.validPdf()).clean()).isTrue();
    }

    @Test
    void a_pdf_carrying_the_eicar_string_is_rejected() {
        byte[] eicar = SignatureMalwareScanner.eicarBytes();
        byte[] pdf = ResumeFixtures.pdf(ResumeFixtures.RESUME_LINES, doc -> {
        });
        byte[] tagged = new byte[pdf.length + eicar.length + 2];
        System.arraycopy(pdf, 0, tagged, 0, pdf.length);
        tagged[pdf.length] = '\n';
        System.arraycopy(eicar, 0, tagged, pdf.length + 1, eicar.length);
        tagged[tagged.length - 1] = '\n';
        rejects(tagged, FileKind.PDF, "Eicar-Test-Signature");
    }

    @Test
    void eicar_hidden_inside_a_compressed_docx_part_is_rejected() {
        rejects(ResumeFixtures.docxWithEntry("word/media/payload.txt", SignatureMalwareScanner.eicarBytes()),
                FileKind.DOCX, "Eicar-Test-Signature");
    }

    @Test
    void an_unreachable_scanner_fails_closed() {
        ResumeSecurityPipeline closed = new ResumeSecurityPipeline(new ClamAvMalwareScanner("127.0.0.1", 1, 200));
        assertThatThrownBy(() -> closed.check(ResumeFixtures.validPdf(), FileKind.PDF))
                .isInstanceOf(MalwareScannerService.ScannerUnavailableException.class);
    }

    @Test
    void the_clamav_adapter_streams_the_file_and_reads_the_verdict() throws Exception {
        AtomicReference<byte[]> received = new AtomicReference<>();
        try (ServerSocket server = new ServerSocket(0, 1, java.net.InetAddress.getLoopbackAddress())) {
            Thread daemon = fakeDaemon(server, received, "stream: OK");
            byte[] data = ResumeFixtures.validPdf();
            var result = new ClamAvMalwareScanner("127.0.0.1", server.getLocalPort(), 2000).scan(data);
            daemon.join(2000);
            assertThat(result.clean()).isTrue();
            assertThat(received.get()).isEqualTo(data);
        }
        try (ServerSocket server = new ServerSocket(0, 1, java.net.InetAddress.getLoopbackAddress())) {
            Thread daemon = fakeDaemon(server, new AtomicReference<>(), "stream: Win.Test.Malware-1 FOUND");
            var result = new ClamAvMalwareScanner("127.0.0.1", server.getLocalPort(), 2000).scan(ResumeFixtures.validPdf());
            daemon.join(2000);
            assertThat(result.clean()).isFalse();
            assertThat(result.signature()).isEqualTo("Win.Test.Malware-1");
        }
    }

    @Test
    void a_clamav_error_reply_fails_closed() {
        assertThatThrownBy(() -> ClamAvMalwareScanner.parse("INSTREAM size limit exceeded. ERROR"))
                .isInstanceOf(MalwareScannerService.ScannerUnavailableException.class);
    }

    /** Speaks just enough of the clamd INSTREAM protocol: command, length-prefixed chunks, zero length, reply. */
    private static Thread fakeDaemon(ServerSocket server, AtomicReference<byte[]> received, String reply) {
        Thread thread = new Thread(() -> {
            try (var socket = server.accept()) {
                DataInputStream in = new DataInputStream(socket.getInputStream());
                byte[] command = in.readNBytes("zINSTREAM\0".length());
                assertThat(new String(command, StandardCharsets.US_ASCII)).isEqualTo("zINSTREAM\0");
                ByteArrayOutputStream body = new ByteArrayOutputStream();
                int length;
                while ((length = in.readInt()) > 0) {
                    body.write(in.readNBytes(length));
                }
                received.set(body.toByteArray());
                socket.getOutputStream().write((reply + "\0").getBytes(StandardCharsets.US_ASCII));
                socket.getOutputStream().flush();
            } catch (IOException e) {
                throw new java.io.UncheckedIOException(e);
            }
        });
        thread.start();
        return thread;
    }

    // ---- names and extensions ----

    @ParameterizedTest
    @ValueSource(strings = {"resume.doc", "resume.txt", "resume.rtf", "setup.exe", "bundle.zip", "resume", "resume.pdf.exe",
            "macro.docm", "page.html", "script.sh"})
    void only_pdf_and_docx_extensions_are_accepted(String name) {
        assertThatThrownBy(() -> UploadRules.kindFromName(name))
                .isInstanceOfSatisfying(UploadRules.InvalidUploadException.class,
                        e -> assertThat(e.code()).isEqualTo("UNSUPPORTED_FILE_TYPE"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"../../malicious.pdf", "..\\..\\malicious.pdf", "/etc/passwd.pdf", "C:\\x\\evil.docx",
            "a/b.pdf", "evil.pdf\0.exe", "..pdf"})
    void path_traversal_names_are_rejected(String name) {
        assertThatThrownBy(() -> UploadRules.kindFromName(name))
                .isInstanceOfSatisfying(UploadRules.InvalidUploadException.class,
                        e -> assertThat(e.code()).isEqualTo("INVALID_FILENAME"));
    }

    @Test
    void pdf_and_docx_names_are_accepted_in_any_case() {
        assertThat(UploadRules.kindFromName("My Resume.PDF")).isEqualTo(FileKind.PDF);
        assertThat(UploadRules.kindFromName("cv.Docx")).isEqualTo(FileKind.DOCX);
    }
}
