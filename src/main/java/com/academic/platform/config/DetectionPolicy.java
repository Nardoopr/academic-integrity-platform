package com.academic.platform.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Единый источник истины для порога решения «работа считается ИИ».
 *
 * Это точка, в которой платформа реально флагует/обвиняет — её и подбирает
 * {@code ml/eval/correctness_eval.py} под бюджет ложных срабатываний. Раньше
 * порог был зашит в нескольких местах (тиры FeedbackMessages, оценка качества).
 * Теперь — одно конфигурируемое значение {@code ml.decision-threshold}.
 *
 * Дефолт 0.80 сохраняет прежнее поведение (тиры 80/60/40/20).
 */
@Component
public class DetectionPolicy {

    private final int decisionPercent;

    public DetectionPolicy(@Value("${ml.decision-threshold:0.80}") double threshold) {
        // здравый диапазон: не флагуем ниже 50% и не требуем нереальных 100%
        double clamped = Math.max(0.50, Math.min(0.99, threshold));
        this.decisionPercent = (int) Math.round(clamped * 100);
    }

    /** Порог решения в процентах (например, 80). */
    public int decisionPercent() {
        return decisionPercent;
    }

    /** Считает ли модель работу ИИ при данной вероятности (в %). */
    public boolean isAi(int aiPercent) {
        return aiPercent >= decisionPercent;
    }
}
