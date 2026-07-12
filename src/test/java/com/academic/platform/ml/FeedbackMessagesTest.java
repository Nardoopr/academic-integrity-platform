package com.academic.platform.ml;

import com.academic.platform.dto.DetectionResult;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class FeedbackMessagesTest {

    @Test
    void highConfidenceOnlyFrom85Percent() {
        DetectionResult r85 = FeedbackMessages.build(0.85, "essay");
        assertTrue(r85.getFeedback().contains("высокой уверенностью"));
        assertEquals(85, r85.getAiWrittenPercent());
        assertEquals(15, r85.getQualityScore());

        // 84% — ещё НЕ обвинительный вердикт, только «требует проверки»
        DetectionResult r84 = FeedbackMessages.build(0.84, "essay");
        assertFalse(r84.getFeedback().contains("высокой уверенностью"));
        assertTrue(r84.getRecommendation().contains("ручная проверка"));
    }

    @Test
    void uncertaintyZoneMakesNoClaims() {
        DetectionResult r = FeedbackMessages.build(0.50, "essay");
        assertTrue(r.getFeedback().contains("неопределённости"));
        assertTrue(r.getRecommendation().contains("Не используйте эту оценку"));
    }

    @Test
    void lowScoresAreHumanVerdicts() {
        assertTrue(FeedbackMessages.build(0.30, "essay").getFeedback().contains("самостоятельно"));
        assertTrue(FeedbackMessages.build(0.05, "essay").getFeedback().contains("человеком"));
    }

    @Test
    void codeDomainDoesNotMentionHighlightedFragments() {
        DetectionResult r = FeedbackMessages.build(0.70, "code");
        assertFalse(r.getRecommendation().contains("подсвеченные"));
        DetectionResult rHigh = FeedbackMessages.build(0.95, "code");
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
