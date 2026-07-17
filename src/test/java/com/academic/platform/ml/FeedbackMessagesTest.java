package com.academic.platform.ml;

import com.academic.platform.dto.DetectionResult;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class FeedbackMessagesTest {

    private static final int DP = 85; // калиброванный порог essay_v4

    @Test
    void highConfidenceOnlyFromDecisionThreshold() {
        DetectionResult r85 = FeedbackMessages.build(0.85, "essay", DP);
        assertTrue(r85.getFeedback().contains("высокой уверенностью"));
        assertEquals(85, r85.getAiWrittenPercent());
        assertEquals(15, r85.getQualityScore());
        assertEquals(0.85, r85.getRawAiProbability(), 1e-9);

        // 84% — ещё НЕ обвинительный вердикт, только «требует проверки»
        DetectionResult r84 = FeedbackMessages.build(0.84, "essay", DP);
        assertFalse(r84.getFeedback().contains("высокой уверенностью"));
        assertTrue(r84.getRecommendation().contains("ручная проверка"));
    }

    @Test
    void decisionThresholdScalesWholeGradient() {
        // порог из DetectionPolicy двигает границу обвинения без правки кода
        assertFalse(FeedbackMessages.build(0.85, "essay", 90).getFeedback()
                .contains("высокой уверенностью"), "при пороге 90 скор 85 не обвиняется");
        assertTrue(FeedbackMessages.build(0.60, "essay", 60).getFeedback()
                .contains("высокой уверенностью"), "при пороге 60 скор 60 обвиняется");
    }

    @Test
    void uncertaintyZoneMakesNoClaims() {
        DetectionResult r = FeedbackMessages.build(0.50, "essay", DP);
        assertTrue(r.getFeedback().contains("неопределённости"));
        assertTrue(r.getRecommendation().contains("Не используйте эту оценку"));
    }

    @Test
    void lowScoresAreHumanVerdicts() {
        assertTrue(FeedbackMessages.build(0.30, "essay", DP).getFeedback().contains("самостоятельно"));
        assertTrue(FeedbackMessages.build(0.05, "essay", DP).getFeedback().contains("человеком"));
    }

    @Test
    void codeDomainDoesNotMentionHighlightedFragments() {
        DetectionResult r = FeedbackMessages.build(0.70, "code", 75);
        assertFalse(r.getRecommendation().contains("подсвеченные"));
        DetectionResult rHigh = FeedbackMessages.build(0.95, "code", 75);
        assertFalse(rHigh.getHumanIndicators().contains("посегментный"));
    }

    @Test
    void unsupportedLanguageHasNoScores() {
        DetectionResult r = FeedbackMessages.unsupportedLanguage();
        assertNull(r.getAiWrittenPercent());
        assertNull(r.getQualityScore());
        assertNotNull(r.getFeedback());
        assertTrue(r.getFeedback().contains("англоязычные"));
    }
}
