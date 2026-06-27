package com.academic.platform.ml;

import com.academic.platform.dto.DetectionResult;

/**
 * Правила для генерации русскоязычного отзыва на основе вероятности AI.
 * Обе модели (essay и code) возвращают только вероятность — feedback, indicators
 * и recommendation формируются здесь по порогам. Это корректно: сами признаки
 * «объяснимы» через уровень уверенности модели.
 */
public final class FeedbackMessages {

    private FeedbackMessages() {}

    /**
     * @param decisionPercent порог «уверенно ИИ» (из DetectionPolicy). Нижние
     *        тиры берутся как 0.75 / 0.50 / 0.25 от него, поэтому весь градиент
     *        обвинения масштабируется одним калиброванным числом. При 80 это
     *        прежние 80/60/40/20.
     */
    public static DetectionResult build(double aiProbability, String domain, int decisionPercent) {
        int aiPercent = (int) Math.round(aiProbability * 100);
        int qualityScore = 100 - aiPercent; // чем больше похоже на человека, тем выше «authenticity»

        int tConfident = decisionPercent;
        int tHigh = (int) Math.round(decisionPercent * 0.75);
        int tMixed = (int) Math.round(decisionPercent * 0.50);
        int tMinor = (int) Math.round(decisionPercent * 0.25);

        String feedback;
        String aiIndicators;
        String humanIndicators;
        String recommendation;

        if (aiPercent >= tConfident) {
            feedback = "Модель с высокой уверенностью определила, что работа написана ИИ.";
            aiIndicators = "Характерная для LLM структура, равномерный стиль, клишированные формулировки.";
            humanIndicators = "Признаков индивидуального стиля не обнаружено.";
            recommendation = "Рекомендуется вызвать студента на устную защиту работы.";
        } else if (aiPercent >= tHigh) {
            feedback = "Высокая вероятность использования ИИ при написании работы.";
            aiIndicators = "Заметны шаблонные конструкции и стилистическая равномерность, типичные для LLM.";
            humanIndicators = "Присутствуют отдельные элементы, возможно написанные человеком или отредактированные.";
            recommendation = "Стоит уточнить у студента происхождение работы.";
        } else if (aiPercent >= tMixed) {
            feedback = "Смешанные признаки. Возможно частичное использование ИИ или редактирование AI-текста.";
            aiIndicators = "Есть фрагменты с признаками генерации LLM.";
            humanIndicators = "Есть признаки собственного стиля и неравномерность изложения.";
            recommendation = "Задайте студенту уточняющие вопросы по работе.";
        } else if (aiPercent >= tMinor) {
            feedback = "Работа скорее всего написана самостоятельно, незначительные признаки AI-подсказок возможны.";
            aiIndicators = "Минимальные признаки шаблонности.";
            humanIndicators = "Индивидуальный стиль, вариативность формулировок.";
            recommendation = "Работу можно принять. При сомнениях — уточните у студента отдельные места.";
        } else {
            feedback = "Модель уверенно определила, что работа написана человеком самостоятельно.";
            aiIndicators = "Признаков использования ИИ не обнаружено.";
            humanIndicators = "Выражен индивидуальный авторский стиль, естественная вариативность.";
            recommendation = "Работу можно принимать.";
        }

        if ("code".equals(domain)) {
            // Небольшая адаптация формулировок под код
            aiIndicators = aiIndicators
                    .replace("стиль", "стиль кодирования")
                    .replace("формулировки", "имена и структуры");
        }

        return DetectionResult.builder()
                .qualityScore(qualityScore)
                .aiWrittenPercent(aiPercent)
                .feedback(feedback)
                .aiIndicators(aiIndicators)
                .humanIndicators(humanIndicators)
                .recommendation(recommendation)
                .build();
    }
}
