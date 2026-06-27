package com.academic.platform.ml;

import com.academic.platform.dto.DetectionResult;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Порог решения должен управлять именно ГРАНИЦЕЙ ОБВИНЕНИЯ (рекомендация вызвать
 * на устную защиту). Это ядро правильности: не обвинять человека раньше времени.
 */
class FeedbackMessagesTest {

    private static final String ACCUSATION = "устную защиту";

    @Test
    void defaultThreshold80ReproducesLegacyTiers() {
        // 80% -> уверенно ИИ (вызов на защиту); 79% -> ещё нет
        assertThat(FeedbackMessages.build(0.80, "essay", 80).getRecommendation())
                .contains(ACCUSATION);
        assertThat(FeedbackMessages.build(0.79, "essay", 80).getRecommendation())
                .doesNotContain(ACCUSATION);
    }

    @Test
    void higherThresholdProtectsAgainstAccusation() {
        // при пороге 90 работа на 85% НЕ обвиняется
        DetectionResult r = FeedbackMessages.build(0.85, "essay", 90);
        assertThat(r.getAiWrittenPercent()).isEqualTo(85);
        assertThat(r.getRecommendation()).doesNotContain(ACCUSATION);
    }

    @Test
    void lowerThresholdFlagsEarlier() {
        // при пороге 60 работа на 60% уже идёт как уверенно-ИИ
        assertThat(FeedbackMessages.build(0.60, "essay", 60).getRecommendation())
                .contains(ACCUSATION);
    }

    @Test
    void cleanHumanTextStaysHuman() {
        DetectionResult r = FeedbackMessages.build(0.05, "essay", 80);
        assertThat(r.getAiWrittenPercent()).isEqualTo(5);
        assertThat(r.getFeedback()).contains("человек");
    }
}
