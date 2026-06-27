package com.academic.platform.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Единый источник истины для порога решения «работа считается ИИ» — ОТДЕЛЬНО по
 * доменам, потому что бенчмарк показал разное поведение:
 *  - код: FPR хорошо чинится порогом → ~0.75 даёт ~0.8% ложных обвинений;
 *  - эссе: модель переуверенная, порог почти не двигает FPR (пол ~6%), поэтому
 *    держим высокий порог и НЕ полагаемся на авто-вердикт (см. provenance + вердикт).
 *
 * Значения подбираются {@code ml/eval/benchmark.py} под бюджет ложных обвинений.
 */
@Component
public class DetectionPolicy {

    private final int essayPercent;
    private final int codePercent;

    public DetectionPolicy(
            @Value("${ml.decision-threshold.essay:0.90}") double essay,
            @Value("${ml.decision-threshold.code:0.75}") double code) {
        this.essayPercent = toPercent(essay);
        this.codePercent = toPercent(code);
    }

    private static int toPercent(double t) {
        double clamped = Math.max(0.50, Math.min(0.99, t));
        return (int) Math.round(clamped * 100);
    }

    /** Порог решения «работа = ИИ» в % для домена ("code" → код, иначе эссе). */
    public int decisionPercent(String domain) {
        return "code".equals(domain) ? codePercent : essayPercent;
    }

    public boolean isAi(int aiPercent, String domain) {
        return aiPercent >= decisionPercent(domain);
    }
}
