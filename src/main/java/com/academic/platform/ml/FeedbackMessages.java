package com.academic.platform.ml;

import com.academic.platform.dto.DetectionResult;

/**
 * Правила генерации русскоязычного отзыва на основе вероятности AI.
 *
 * Пороги откалиброваны по threshold sweep на тестовой выборке v3 (n=6243):
 * при 0.85 Precision = 0.99 (~1% ложных обвинений), поэтому обвинительная
 * формулировка используется только с 85%. Диапазон 40–60% — зона
 * неопределённости модели: там честно сообщаем, что вывода нет.
 *
 * Формулировки описывают только то, что модель реально измерила (вероятность),
 * без выдуманных «лингвистических признаков».
 */
public final class FeedbackMessages {

    /** Порог обвинительного вердикта: Precision≈0.99 на тесте v3. */
    public static final int T_HIGH = 85;
    public static final int T_ELEVATED = 60;
    public static final int T_UNCERTAIN = 40;
    public static final int T_LOW = 20;

    private FeedbackMessages() {}

    public static DetectionResult build(double aiProbability, String domain) {
        int aiPercent = (int) Math.round(aiProbability * 100);
        int qualityScore = 100 - aiPercent; // чем больше похоже на человека, тем выше «authenticity»
        boolean essay = "essay".equals(domain);

        String feedback;
        String aiIndicators;
        String humanIndicators;
        String recommendation;

        if (aiPercent >= T_HIGH) {
            feedback = "Модель с высокой уверенностью (" + aiPercent + "%) относит текст к сгенерированному ИИ.";
            aiIndicators = "Вероятность выше калиброванного порога 85%, при котором доля ложных срабатываний "
                    + "на тестовой выборке ~1%.";
            humanIndicators = essay
                    ? "Фрагментов с уверенно «человеческим» скором модель не выделила (см. посегментный анализ)."
                    : "Признаков в пользу самостоятельного написания модель не нашла.";
            recommendation = "Рекомендуется устная защита работы. Оценка модели — сильный сигнал, "
                    + "но не доказательство; итоговое решение за преподавателем.";
        } else if (aiPercent >= T_ELEVATED) {
            feedback = "Повышенная вероятность использования ИИ (" + aiPercent + "%), "
                    + "но ниже порога высокой уверенности (85%).";
            aiIndicators = "Скор модели заметно выше нейтрального.";
            humanIndicators = "В этом диапазоне встречаются и самостоятельные работы с формальным стилем — "
                    + "возможен ложный сигнал.";
            recommendation = essay
                    ? "Требуется ручная проверка: просмотрите подсвеченные фрагменты и задайте студенту "
                    + "уточняющие вопросы по содержанию."
                    : "Требуется ручная проверка: задайте студенту уточняющие вопросы по решению.";
        } else if (aiPercent >= T_UNCERTAIN) {
            feedback = "Зона неопределённости (" + aiPercent + "%): модель не может надёжно отличить "
                    + "самостоятельную работу от сгенерированной.";
            aiIndicators = "Смешанные сигналы — возможно частичное использование ИИ или редактирование.";
            humanIndicators = "Смешанные сигналы — однозначного сходства с генерацией нет.";
            recommendation = "Не используйте эту оценку как основание для решений — проверьте работу по существу.";
        } else if (aiPercent >= T_LOW) {
            feedback = "Работа скорее всего написана самостоятельно (вероятность ИИ " + aiPercent + "%).";
            aiIndicators = "Слабые сигналы генерации, ниже зоны неопределённости.";
            humanIndicators = "Скор модели в диапазоне, характерном для самостоятельных работ.";
            recommendation = "Работу можно принять. При сомнениях уточните отдельные места у студента.";
        } else {
            feedback = "Модель уверенно относит работу к написанным человеком (вероятность ИИ " + aiPercent + "%).";
            aiIndicators = "Признаков генерации не обнаружено.";
            humanIndicators = "Скор модели в уверенно «человеческой» зоне.";
            recommendation = "Работу можно принимать.";
        }

        return DetectionResult.builder()
                .qualityScore(qualityScore)
                .aiWrittenPercent(aiPercent)
                .rawAiProbability(aiProbability)
                .feedback(feedback)
                .aiIndicators(aiIndicators)
                .humanIndicators(humanIndicators)
                .recommendation(recommendation)
                .build();
    }

    /**
     * Текст не на английском: модель обучена только на английских эссе,
     * её скор был бы бессмысленным. Проценты остаются null.
     */
    public static DetectionResult unsupportedLanguage() {
        return DetectionResult.builder()
                .feedback("Автоматическая детекция не выполнена: модель поддерживает только англоязычные "
                        + "тексты. Проверьте работу вручную.")
                .build();
    }
}
