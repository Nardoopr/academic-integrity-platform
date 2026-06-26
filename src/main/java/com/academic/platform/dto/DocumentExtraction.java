package com.academic.platform.dto;

/**
 * Результат извлечения из загруженного документа: текст + метаданные-провенанс.
 * Метаданные (автор, приложение-создатель, время правок, число ревизий) —
 * вспомогательный сигнал происхождения: пустой автор / нулевое время правок
 * при объёмном тексте = повод уточнить, как создавалась работа.
 */
public record DocumentExtraction(
        String text,
        String fileName,
        String format,        // PDF, DOCX, ODT, TXT, ...
        String author,
        String application,    // приложение-создатель документа
        Integer editMinutes,   // суммарное время редактирования (если есть)
        Integer revisions      // число ревизий (если есть)
) {}
