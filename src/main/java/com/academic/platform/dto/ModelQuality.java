package com.academic.platform.dto;

import java.util.List;

/**
 * Качество модели на РЕАЛЬНЫХ данных — как часто предсказание детектора
 * совпадает с вердиктом преподавателя. Это замыкает петлю обучения:
 * накопленные метки превращаются в измеримый сигнал качества и в датасет
 * для переобучения.
 *
 * Бинарная оценка считается только по вердиктам AI / HUMAN (MIXED и UNSURE
 * исключаются) и только там, где есть предсказание модели.
 */
public record ModelQuality(
        long totalLabeled,     // всего размеченных работ
        long evaluable,        // из них пригодны для бинарной оценки
        long mixedOrUnsure,    // вердиктов MIXED/UNSURE (вне бинарной оценки)
        int tp, int fp, int tn, int fn,
        Integer agreementPct,  // совпадение модель↔учитель, % (null если нет данных)
        Integer precisionPct,  // точность по классу «AI»
        Integer recallPct,     // полнота по классу «AI»
        List<LabeledExample> recent
) {
    public record LabeledExample(
            Long id,
            String modelVersion,
            Integer predictedAiPercent,
            String teacherVerdict,
            boolean agreed,        // совпало ли с моделью (для бинарных)
            String snippet
    ) {}
}
