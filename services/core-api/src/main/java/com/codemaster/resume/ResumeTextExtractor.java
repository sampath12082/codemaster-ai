package com.codemaster.resume;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Locale;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.apache.poi.xwpf.usermodel.IBodyElement;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.apache.poi.xwpf.usermodel.XWPFTable;
import org.apache.poi.xwpf.usermodel.XWPFTableCell;
import org.apache.poi.xwpf.usermodel.XWPFTableRow;

/** Reads plain text from a file that has already passed the security pipeline. Line breaks are kept. */
public final class ResumeTextExtractor {

    static final int MAX_CHARS = 200_000;

    private ResumeTextExtractor() {
    }

    public static String extract(byte[] data, FileKind kind) throws IOException {
        String text = switch (kind) {
            case PDF -> pdfText(data);
            case DOCX -> docxText(data);
        };
        String cleaned = text.replace("\r\n", "\n").replace('\r', '\n').replace(' ', ' ').strip();
        return cleaned.length() > MAX_CHARS ? cleaned.substring(0, MAX_CHARS) : cleaned;
    }

    private static String pdfText(byte[] data) throws IOException {
        try (PDDocument document = Loader.loadPDF(data)) {
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            return stripper.getText(document);
        }
    }

    private static String docxText(byte[] data) throws IOException {
        try (XWPFDocument document = new XWPFDocument(new ByteArrayInputStream(data))) {
            StringBuilder out = new StringBuilder();
            for (IBodyElement element : document.getBodyElements()) {
                if (element instanceof XWPFParagraph paragraph) {
                    appendParagraph(out, paragraph);
                } else if (element instanceof XWPFTable table) {
                    for (XWPFTableRow row : table.getRows()) {
                        for (XWPFTableCell cell : row.getTableCells()) {
                            for (XWPFParagraph paragraph : cell.getParagraphs()) {
                                appendParagraph(out, paragraph);
                            }
                        }
                    }
                }
            }
            return out.toString();
        }
    }

    private static void appendParagraph(StringBuilder out, XWPFParagraph paragraph) {
        String text = paragraph.getText();
        if (text == null) {
            return;
        }
        // A list paragraph (a bullet in the document) is written with a bullet, so the structurer can see it.
        boolean listItem = paragraph.getNumID() != null && !text.isBlank();
        String line = text.strip();
        if (!line.isEmpty()) {
            out.append(listItem && !line.toLowerCase(Locale.ROOT).startsWith("-") ? "- " : "").append(line);
        }
        out.append('\n');
    }
}
