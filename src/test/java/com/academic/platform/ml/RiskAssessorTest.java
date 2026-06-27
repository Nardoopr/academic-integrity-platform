package com.academic.platform.ml;

import com.academic.platform.config.DetectionPolicy;
import com.academic.platform.dto.RiskAssessment;
import com.academic.platform.model.Submission;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Модельный фактор в риск-вью должен использовать тот же порог решения, что и
 * остальная платформа — иначе риск и обвинение расходятся.
 */
class RiskAssessorTest {

    private static String modelSeverity(int aiPercent, double threshold) {
        RiskAssessor ra = new RiskAssessor(new DetectionPolicy(threshold, threshold));
        Submission s = Submission.builder().aiWrittenPercent(aiPercent).content("x").build();
        RiskAssessment r = ra.assess(s);
        return r.factors().get(0).severity(); // первый фактор — всегда модельный
    }

    @Test
    void modelFactorHighAtOrAboveThreshold() {
        assertThat(modelSeverity(85, 0.80)).isEqualTo("high"); // 85 >= 80
    }

    @Test
    void higherThresholdDowngradesSameScore() {
        // тот же 85%, но порог 0.90 -> уже не «high», а «medium» (защита от обвинения)
        assertThat(modelSeverity(85, 0.90)).isEqualTo("medium"); // 85 < 90, 85 >= 45
    }

    @Test
    void lowScoreIsLow() {
        assertThat(modelSeverity(10, 0.80)).isEqualTo("low");
    }
}
