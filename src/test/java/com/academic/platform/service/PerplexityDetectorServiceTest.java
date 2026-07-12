package com.academic.platform.service;

import com.academic.platform.ml.ModelResourceLoader;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.DefaultResourceLoader;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Интеграционные тесты perplexity-канала (GPT-2 int8 ONNX).
 * Скипаются, если модель не выложена локально.
 */
class PerplexityDetectorServiceTest {

    private static PerplexityDetectorService service;

    private static final String SAMPLE = """
            Social media has become an integral part of modern life, influencing communication, \
            relationships, and even mental health. While platforms offer unprecedented opportunities \
            for connection, they also raise serious concerns that cannot be ignored. Excessive use \
            has been linked to increased rates of anxiety and depression, particularly among teenagers. \
            Studies show that constant comparison to curated online personas can damage self-esteem.""";

    @BeforeAll
    static void setUp() {
        service = new PerplexityDetectorService(
                new ModelResourceLoader(new DefaultResourceLoader()),
                "classpath:models/gpt2_lm.onnx",
                "classpath:models/gpt2_tokenizer");
        service.init();
    }

    @Test
    void statsAreSaneOnNormalText() {
        Assumptions.assumeTrue(service.isAvailable(), "GPT-2 ONNX model not present locally");

        PerplexityDetectorService.PerplexityStats stats = service.analyze(SAMPLE);
        assertNotNull(stats);
        assertTrue(stats.nPositions() > 50);
        assertTrue(Double.isFinite(stats.dNorm()));
        // средний -log p на токен для связного английского: примерно 1..8
        assertTrue(stats.logPpl() > 0.5 && stats.logPpl() < 10.0,
                "logPpl out of sane range: " + stats.logPpl());
    }

    @Test
    void longTextIsScoredAcrossWindows() {
        Assumptions.assumeTrue(service.isAvailable(), "GPT-2 ONNX model not present locally");

        String longText = (SAMPLE + "\n\n").repeat(20); // > 1024 токенов GPT-2
        PerplexityDetectorService.PerplexityStats stats = service.analyze(longText);
        assertNotNull(stats);
        assertTrue(stats.nPositions() > 1024,
                "windowing must cover more than one 1024-token window, got " + stats.nPositions());
    }

    @Test
    void tooShortTextAbstains() {
        Assumptions.assumeTrue(service.isAvailable(), "GPT-2 ONNX model not present locally");
        assertNull(service.analyze("Too short."));
    }

    /**
     * Паритет с Python-калибровкой (ml/train/calibrate_essay_ensemble.py,
     * fastdetect_stats на этом же тексте): Java-инференс обязан давать те же
     * статистики, иначе калиброванные коэффициенты неприменимы.
     */
    @Test
    void matchesPythonReferencePipeline() {
        Assumptions.assumeTrue(service.isAvailable(), "GPT-2 ONNX model not present locally");

        PerplexityDetectorService.PerplexityStats stats = service.analyze(SAMPLE);
        assertNotNull(stats);
        assertEquals(72, stats.nPositions(), "tokenization must match HF fast tokenizer");
        assertEquals(0.208788, stats.dNorm(), 0.02);
        assertEquals(3.478152, stats.logPpl(), 0.02);
    }
}
