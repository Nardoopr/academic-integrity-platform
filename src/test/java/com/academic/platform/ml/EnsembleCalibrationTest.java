package com.academic.platform.ml;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.DefaultResourceLoader;

import static org.junit.jupiter.api.Assertions.*;

class EnsembleCalibrationTest {

    private static EnsembleCalibration load(String path) {
        EnsembleCalibration c = new EnsembleCalibration(
                new ModelResourceLoader(new DefaultResourceLoader()), path);
        c.init();
        return c;
    }

    @Test
    void loadsCoefficientsAndComputesProbabilities() {
        EnsembleCalibration c = load("classpath:calibration-test/essay_ensemble_test.json");
        assertTrue(c.isAvailable());

        // sigmoid(0 + 2*1.0 - 1*2.0) = sigmoid(0) = 0.5
        assertEquals(0.5, c.pplProbability(1.0, 2.0), 1e-9);
        // sigmoid(0.5 + 1*logit(0.5) + 2*1.0 - 1*2.0) = sigmoid(0.5)
        assertEquals(1.0 / (1.0 + Math.exp(-0.5)), c.ensembleProbability(0.5, 1.0, 2.0), 1e-9);
    }

    @Test
    void missingFileDegradesGracefully() {
        EnsembleCalibration c = load("classpath:calibration-test/nope.json");
        assertFalse(c.isAvailable());
    }

    @Test
    void logitIsClampedAtExtremes() {
        assertTrue(Double.isFinite(EnsembleCalibration.logit(0.0)));
        assertTrue(Double.isFinite(EnsembleCalibration.logit(1.0)));
        assertEquals(0.0, EnsembleCalibration.logit(0.5), 1e-9);
    }
}
