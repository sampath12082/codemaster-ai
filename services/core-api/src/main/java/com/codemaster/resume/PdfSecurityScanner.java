package com.codemaster.resume;

import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.IdentityHashMap;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.cos.COSArray;
import org.apache.pdfbox.cos.COSBase;
import org.apache.pdfbox.cos.COSDictionary;
import org.apache.pdfbox.cos.COSDocument;
import org.apache.pdfbox.cos.COSName;
import org.apache.pdfbox.cos.COSObject;
import org.apache.pdfbox.cos.COSObjectKey;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.encryption.InvalidPasswordException;

/**
 * Refuses PDFs that can run code or open things on their own. Two passes: a scan of the raw bytes for forbidden
 * names (with #xx escapes decoded, so {@code /Java#53cript} is caught), and a walk of every object PDFBox can reach,
 * which also covers objects hidden inside compressed object streams.
 */
public final class PdfSecurityScanner {

    static final Set<String> FORBIDDEN = Set.of(
            "JavaScript", "JS", "Launch", "EmbeddedFile", "EmbeddedFiles", "OpenAction", "AA", "RichMedia");
    static final int MAX_PAGES = 30;

    private static final Pattern NAME = Pattern.compile("/([^\\s()<>\\[\\]{}/%]+)");
    private static final Pattern ESCAPE = Pattern.compile("#([0-9A-Fa-f]{2})");

    private PdfSecurityScanner() {
    }

    public static void scan(byte[] data) throws ScanRejectedException {
        scanRawNames(data);
        try (PDDocument document = Loader.loadPDF(data)) {
            if (document.isEncrypted()) {
                throw new ScanRejectedException("Encrypted PDFs cannot be checked. Upload an unencrypted copy.");
            }
            if (document.getNumberOfPages() > MAX_PAGES) {
                throw new ScanRejectedException("The PDF has more than " + MAX_PAGES + " pages.");
            }
            walkObjects(document.getDocument());
        } catch (ScanRejectedException e) {
            throw e;
        } catch (InvalidPasswordException e) {
            throw new ScanRejectedException("Encrypted PDFs cannot be checked. Upload an unencrypted copy.");
        } catch (Exception | StackOverflowError e) {
            // A deeply nested structure is treated like any other unreadable file.
            throw new ScanRejectedException("The file is not a readable PDF.");
        }
    }

    private static void scanRawNames(byte[] data) throws ScanRejectedException {
        String text = new String(data, StandardCharsets.ISO_8859_1);
        Matcher names = NAME.matcher(text);
        while (names.find()) {
            String name = decode(names.group(1));
            if (FORBIDDEN.contains(name)) {
                throw reject(name);
            }
        }
    }

    private static String decode(String raw) {
        Matcher escapes = ESCAPE.matcher(raw);
        StringBuilder out = new StringBuilder();
        while (escapes.find()) {
            escapes.appendReplacement(out,
                    Matcher.quoteReplacement(String.valueOf((char) Integer.parseInt(escapes.group(1), 16))));
        }
        escapes.appendTail(out);
        return out.toString();
    }

    private static void walkObjects(COSDocument document) throws Exception {
        Set<COSBase> seen = Collections.newSetFromMap(new IdentityHashMap<>());
        for (COSObjectKey key : document.getXrefTable().keySet()) {
            COSObject object = document.getObjectFromPool(key);
            walk(object.getObject(), seen);
        }
        walk(document.getTrailer(), seen);
    }

    private static void walk(COSBase node, Set<COSBase> seen) throws ScanRejectedException {
        if (node == null || !seen.add(node)) {
            return;
        }
        if (node instanceof COSObject object) {
            walk(object.getObject(), seen);
        } else if (node instanceof COSName name) {
            if (FORBIDDEN.contains(name.getName())) {
                throw reject(name.getName());
            }
        } else if (node instanceof COSDictionary dictionary) {
            for (var entry : dictionary.entrySet()) {
                if (FORBIDDEN.contains(entry.getKey().getName())) {
                    throw reject(entry.getKey().getName());
                }
                walk(entry.getValue(), seen);
            }
        } else if (node instanceof COSArray array) {
            for (COSBase item : array) {
                walk(item, seen);
            }
        }
    }

    private static ScanRejectedException reject(String name) {
        return new ScanRejectedException("The PDF contains active content (/" + name + "), which is not allowed.");
    }
}
