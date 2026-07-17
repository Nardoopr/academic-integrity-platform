package com.academic.platform.dto;

/**
 * Поведенческая телеметрия процесса написания работы, собранная на клиенте.
 * Это вспомогательное доказательство происхождения (provenance), НЕ вердикт:
 * большая доля вставки + мало правок = повод уточнить происхождение работы.
 * Значения приходят от браузера, поэтому считаются недоверенными (advisory).
 */
public record SubmissionProvenance(
        Integer pasteEventCount,
        Integer pastedChars,
        Integer largestPasteChars,
        Integer typedChars,
        Integer correctionCount,
        Long activeMs
) {}
