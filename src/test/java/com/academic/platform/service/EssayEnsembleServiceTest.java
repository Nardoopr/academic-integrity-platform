package com.academic.platform.service;

import com.academic.platform.dto.DetectionResult;
import com.academic.platform.ml.EnsembleCalibration;
import com.academic.platform.ml.ModelResourceLoader;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.DefaultResourceLoader;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Интеграционные тесты двухканального ансамбля. Требуют локальных моделей
 * (BERT + GPT-2) и калибровки essay_ensemble.json; иначе скипаются.
 */
class EssayEnsembleServiceTest {

    private static EssayDetectorService bert;
    private static PerplexityDetectorService ppl;
    private static EnsembleCalibration calibration;
    private static EssayEnsembleService ensemble;

    private static final String FORMAL_AI_TEXT = """
            Social media has become an integral part of modern life, influencing communication, \
            relationships, and even mental health. While platforms like Instagram, Twitter, and TikTok \
            offer unprecedented opportunities for connection, they also raise serious concerns that \
            cannot be ignored. First and foremost, social media enables people to stay connected with \
            friends and family across great distances. A single post or message can reach hundreds of \
            people instantly, fostering a sense of community that was impossible before the digital age. \
            However, excessive use of social media has been linked to increased rates of anxiety and \
            depression, particularly among teenagers. In conclusion, while social media offers undeniable \
            benefits, users must approach it with caution and self-awareness in today's interconnected world.""";

    private static final com.academic.platform.config.DetectionPolicy POLICY =
            new com.academic.platform.config.DetectionPolicy(0.85, 0.75);

    @BeforeAll
    static void setUp() {
        ModelResourceLoader loader = new ModelResourceLoader(new DefaultResourceLoader());
        bert = new EssayDetectorService(loader, POLICY,
                "classpath:models/essay_model.onnx", "classpath:models/essay_tokenizer");
        bert.init();
        ppl = new PerplexityDetectorService(loader,
                "classpath:models/gpt2_lm.onnx", "classpath:models/gpt2_tokenizer");
        ppl.init();
        calibration = new EnsembleCalibration(loader, "classpath:models/essay_ensemble.json");
        calibration.init();
        ensemble = new EssayEnsembleService(bert, ppl, calibration, POLICY);
    }

    @Test
    void combinesBothChannelsAndReportsThem() {
        Assumptions.assumeTrue(bert.isAvailable() && ppl.isAvailable() && calibration.isAvailable(),
                "models or calibration not present locally");

        DetectionResult r = ensemble.analyze(FORMAL_AI_TEXT);
        assertNotNull(r);
        assertNotNull(r.getAiWrittenPercent());
        assertNotNull(r.getSpans(), "spans from BERT channel must be preserved");
        assertFalse(r.getSpans().isEmpty());
        assertTrue(r.getAiIndicators().contains("Каналы:"),
                "per-channel transparency must be reported: " + r.getAiIndicators());
    }

    @Test
    void fallsBackToBertWhenCalibrationMissing() {
        Assumptions.assumeTrue(bert.isAvailable(), "BERT model not present locally");

        EnsembleCalibration noCal = new EnsembleCalibration(
                new ModelResourceLoader(new DefaultResourceLoader()), "classpath:models/nope.json");
        noCal.init();
        EssayEnsembleService fallback = new EssayEnsembleService(bert, ppl, noCal, POLICY);

        DetectionResult r = fallback.analyze(FORMAL_AI_TEXT);
        assertNotNull(r);
        assertNotNull(r.getAiWrittenPercent());
        assertFalse(r.getAiIndicators().contains("Каналы:"), "must be pure BERT result");
    }

    @Test
    void nonEnglishPassesThroughLanguageGate() {
        Assumptions.assumeTrue(bert.isAvailable(), "BERT model not present locally");

        DetectionResult r = ensemble.analyze(
                "Әлеуметтік желілер қазіргі өмірдің ажырамас бөлігіне айналды және қарым-қатынасқа, "
                        + "тіпті психикалық денсаулыққа да әсер етеді. Бұл мәтін ағылшын тілінде емес.");
        assertNotNull(r);
        assertNull(r.getAiWrittenPercent());
        assertTrue(r.getFeedback().contains("англоязычные"));
    }
}
