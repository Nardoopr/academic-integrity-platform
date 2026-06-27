package com.academic.platform.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

/**
 * Юнит-тесты документной агрегации детектора эссе (0.6·усечённое среднее + 0.4·макс).
 * Это ядро правильности вердикта по длинному тексту — фиксируем поведение.
 */
class EssayDetectorAggregationTest {

    @Test
    void emptyOrNullIsZero() {
        assertThat(EssayDetectorService.aggregateScores(new double[]{})).isZero();
        assertThat(EssayDetectorService.aggregateScores(null)).isZero();
    }

    @Test
    void allHumanChunksStayLow() {
        double s = EssayDetectorService.aggregateScores(new double[]{0.0, 0.01, 0.02});
        assertThat(s).isCloseTo(0.014, within(1e-9)); // 0.6*0.01 + 0.4*0.02
        assertThat(s).isLessThan(0.05);
    }

    @Test
    void allAiChunksStayHigh() {
        double s = EssayDetectorService.aggregateScores(new double[]{0.98, 0.99, 1.0});
        assertThat(s).isCloseTo(0.994, within(1e-9)); // 0.6*0.99 + 0.4*1.0
        assertThat(s).isGreaterThan(0.95);
    }

    @Test
    void partialAiIsCaughtViaMaxTerm() {
        // 4 человеческих абзаца + 1 явно-ИИ: один ИИ-фрагмент должен заметно поднять скор
        double s = EssayDetectorService.aggregateScores(new double[]{0.0, 0.0, 0.0, 0.0, 1.0});
        assertThat(s).isCloseTo(0.52, within(1e-9)); // mean 0.2, max 1.0 -> 0.6*0.2 + 0.4*1.0
        assertThat(s).isGreaterThan(0.4);
    }

    @Test
    void orderIndependent() {
        double a = EssayDetectorService.aggregateScores(new double[]{1.0, 0.0, 0.0, 0.0, 0.0});
        double b = EssayDetectorService.aggregateScores(new double[]{0.0, 0.0, 0.0, 0.0, 1.0});
        assertThat(a).isCloseTo(b, within(1e-12));
    }
}
