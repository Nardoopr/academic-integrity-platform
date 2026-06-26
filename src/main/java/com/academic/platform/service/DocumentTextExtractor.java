package com.academic.platform.service;

import com.academic.platform.dto.DocumentExtraction;
import lombok.extern.slf4j.Slf4j;
import org.apache.tika.metadata.Metadata;
import org.apache.tika.metadata.TikaCoreProperties;
import org.apache.tika.parser.AutoDetectParser;
import org.apache.tika.parser.ParseContext;
import org.apache.tika.sax.BodyContentHandler;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;

/**
 * Извлекает текст и метаданные из загруженных документов (PDF/DOCX/ODT/TXT/RTF/…)
 * через Apache Tika. Текст идёт в существующие детекторы, метаданные — в provenance.
 */
@Slf4j
@Service
public class DocumentTextExtractor {

    /** Совпадает с лимитом контента в StudentController. */
    private static final int MAX_CHARS = 50_000;

    public DocumentExtraction extract(MultipartFile file) throws IOException {
        AutoDetectParser parser = new AutoDetectParser();
        BodyContentHandler handler = new BodyContentHandler(-1); // без лимита, обрежем сами
        Metadata metadata = new Metadata();
        String fileName = file.getOriginalFilename();
        if (fileName != null && !fileName.isBlank()) {
            metadata.set(TikaCoreProperties.RESOURCE_NAME_KEY, fileName);
        }

        try (InputStream is = file.getInputStream()) {
            parser.parse(is, handler, metadata, new ParseContext());
        } catch (Exception e) {
            log.warn("Tika failed to parse '{}': {}", fileName, e.getMessage());
            throw new IOException("Не удалось прочитать файл: " + e.getMessage(), e);
        }

        String text = handler.toString().trim();
        if (text.length() > MAX_CHARS) {
            text = text.substring(0, MAX_CHARS);
        }

        String contentType = metadata.get(Metadata.CONTENT_TYPE);
        return new DocumentExtraction(
                text,
                fileName,
                shortFormat(contentType, fileName),
                first(metadata, "dc:creator", "meta:author", "Author"),
                first(metadata, "extended-properties:Application", "pdf:producer", "producer", "Application"),
                intOf(first(metadata, "extended-properties:TotalTime")),
                intOf(first(metadata, "cp:revision", "extended-properties:Revision", "Revision-Number"))
        );
    }

    private static String first(Metadata m, String... keys) {
        for (String k : keys) {
            String v = m.get(k);
            if (v != null && !v.isBlank()) return v.trim();
        }
        return null;
    }

    private static Integer intOf(String v) {
        if (v == null) return null;
        try {
            return (int) Math.round(Double.parseDouble(v.trim()));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String shortFormat(String contentType, String fileName) {
        String ct = contentType == null ? "" : contentType.toLowerCase();
        if (ct.contains("pdf")) return "PDF";
        if (ct.contains("wordprocessingml")) return "DOCX";
        if (ct.contains("msword")) return "DOC";
        if (ct.contains("opendocument.text")) return "ODT";
        if (ct.contains("rtf")) return "RTF";
        if (ct.contains("text/plain")) return "TXT";
        if (fileName != null) {
            int dot = fileName.lastIndexOf('.');
            if (dot >= 0 && dot < fileName.length() - 1) {
                return fileName.substring(dot + 1).toUpperCase();
            }
        }
        return "FILE";
    }
}
