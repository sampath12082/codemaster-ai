package com.codemaster.resume;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.BiConsumer;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import javax.xml.XMLConstants;
import javax.xml.parsers.ParserConfigurationException;
import javax.xml.parsers.SAXParser;
import javax.xml.parsers.SAXParserFactory;
import org.xml.sax.Attributes;
import org.xml.sax.SAXException;
import org.xml.sax.SAXParseException;
import org.xml.sax.helpers.DefaultHandler;

/**
 * Inspects a DOCX as a zip, in memory, reading each entry through a bounded stream so a small file that expands to
 * gigabytes (a zip bomb) is stopped. Refuses macros, ActiveX and OLE embeddings, external relationships, entry names
 * that climb out of the archive, and any XML part with a DOCTYPE (the way XML external entity attacks are carried).
 */
public final class DocxSecurityScanner {

    static final int MAX_ENTRIES = 1000;
    static final long MAX_ENTRY_BYTES = 20L * 1024 * 1024;
    static final long MAX_TOTAL_BYTES = 50L * 1024 * 1024;
    static final int MAX_PAYLOAD_SCAN_BYTES = 2 * 1024 * 1024;

    private static final String CONTENT_TYPES = "[Content_Types].xml";
    private static final String MAIN_DOCUMENT = "word/document.xml";
    private static final String MAIN_CONTENT_TYPE = "wordprocessingml.document.main+xml";

    private DocxSecurityScanner() {
    }

    /**
     * Scans the archive. {@code payloads} receives the decompressed bytes of each entry small enough to scan for
     * malware signatures, so a signature inside the compressed archive is not hidden from the scanner.
     */
    public static void scan(byte[] data, BiConsumer<String, byte[]> payloads) throws ScanRejectedException {
        Set<String> names = new HashSet<>();
        long total = 0;
        String contentTypes = null;
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(data))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if (names.size() >= MAX_ENTRIES) {
                    throw new ScanRejectedException("The DOCX archive has too many parts.");
                }
                String name = entry.getName();
                checkName(name);
                if (!names.add(name)) {
                    throw new ScanRejectedException("The DOCX archive repeats a part name.");
                }
                if (entry.isDirectory()) {
                    continue;
                }
                byte[] content = readBounded(zip, Math.min(MAX_ENTRY_BYTES, MAX_TOTAL_BYTES - total));
                total += content.length;
                String lower = name.toLowerCase(Locale.ROOT);
                if (lower.endsWith(".xml") || lower.endsWith(".rels")) {
                    inspectXml(name, content);
                }
                if (name.equals(CONTENT_TYPES)) {
                    contentTypes = new String(content, java.nio.charset.StandardCharsets.UTF_8);
                }
                if (content.length <= MAX_PAYLOAD_SCAN_BYTES) {
                    payloads.accept(name, content);
                }
            }
        } catch (ScanRejectedException e) {
            throw e;
        } catch (IOException e) {
            throw new ScanRejectedException("The file is not a valid DOCX archive.");
        }
        if (!names.contains(CONTENT_TYPES) || !names.contains(MAIN_DOCUMENT) || contentTypes == null) {
            throw new ScanRejectedException("The file is not a real DOCX (it has no Word document part).");
        }
        if (contentTypes.toLowerCase(Locale.ROOT).contains("macroenabled") || !contentTypes.contains(MAIN_CONTENT_TYPE)) {
            throw new ScanRejectedException("The DOCX is macro-enabled or is not a plain Word document.");
        }
    }

    private static void checkName(String name) throws ScanRejectedException {
        String lower = name.toLowerCase(Locale.ROOT);
        if (name.startsWith("/") || name.startsWith("\\") || name.contains("..") || name.contains("\\")
                || name.contains(":") || name.indexOf('\0') >= 0) {
            throw new ScanRejectedException("The DOCX archive contains an unsafe part name.");
        }
        if (lower.endsWith("vbaproject.bin") || lower.endsWith("vbadata.xml") || lower.contains("vbaproject")) {
            throw new ScanRejectedException("The DOCX contains a VBA macro project, which is not allowed.");
        }
        if (lower.startsWith("word/activex/") || lower.startsWith("word/embeddings/")) {
            throw new ScanRejectedException("The DOCX contains embedded objects (ActiveX or OLE), which are not allowed.");
        }
    }

    private static byte[] readBounded(InputStream in, long limit) throws IOException, ScanRejectedException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        long read = 0;
        int n;
        while ((n = in.read(buffer)) > 0) {
            read += n;
            if (read > limit) {
                throw new ScanRejectedException("The DOCX expands to an unreasonable size (possible zip bomb).");
            }
            out.write(buffer, 0, n);
        }
        return out.toByteArray();
    }

    private static void inspectXml(String name, byte[] content) throws ScanRejectedException {
        List<String> external = new ArrayList<>();
        DefaultHandler handler = new DefaultHandler() {
            @Override
            public void startElement(String uri, String local, String qName, Attributes attributes) {
                String mode = attributes.getValue("TargetMode");
                if (mode != null && mode.equalsIgnoreCase("External")) {
                    external.add(attributes.getValue("Target"));
                }
            }
        };
        try {
            parser().parse(new ByteArrayInputStream(content), handler);
        } catch (SAXParseException e) {
            if (String.valueOf(e.getMessage()).toUpperCase(Locale.ROOT).contains("DOCTYPE")) {
                throw new ScanRejectedException("The DOCX contains an XML DOCTYPE or external entity declaration.");
            }
            throw new ScanRejectedException("The DOCX contains malformed XML (" + name + ").");
        } catch (SAXException | IOException e) {
            throw new ScanRejectedException("The DOCX contains unreadable XML (" + name + ").");
        }
        if (!external.isEmpty()) {
            throw new ScanRejectedException("The DOCX contains an external relationship (TargetMode=\"External\"), which is not allowed.");
        }
    }

    /** A parser that refuses DOCTYPE declarations outright, which also rules out external entities and entity bombs. */
    static SAXParser parser() throws ScanRejectedException {
        try {
            SAXParserFactory factory = SAXParserFactory.newInstance();
            factory.setNamespaceAware(true);
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
            factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
            factory.setFeature("http://apache.org/xml/features/nonvalidating/load-external-dtd", false);
            factory.setXIncludeAware(false);
            return factory.newSAXParser();
        } catch (ParserConfigurationException | SAXException e) {
            throw new IllegalStateException("The JDK XML parser cannot be hardened", e);
        }
    }
}
