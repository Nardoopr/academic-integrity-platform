package com.academic.platform.dto;

import java.util.List;

/**
 * Сводная оценка риска целостности работы — прозрачная агрегация всех сигналов
 * (модель + телеметрия процесса + метаданные документа) в один индикатор.
 *
 * Это вспомогательный сигнал для преподавателя, НЕ автоматический вердикт:
 * {@code factors} перечисляет, из чего сложилась оценка, чтобы решение
 * принимал человек.
 */
public record RiskAssessment(
        int score,            // 0-100
        String level,         // low | medium | high
        List<RiskFactor> factors
) {
    /** Один вклад в оценку риска. severity: high | medium | low | info. */
    public record RiskFactor(String severity, String text) {}
}
