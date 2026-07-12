package com.academic.platform.ml;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Коэффициенты логистической калибровки ансамбля essay-детекции,
 * обученные скриптом ml/train/calibrate_essay_ensemble.py:
 *
 *   p_ppl      = sigmoid(w0 + w_dnorm * d_norm + w_logppl * log_ppl)
 *   p_ensemble = sigmoid(w0 + w_bert_logit * logit(p_bert)
 *                            + w_dnorm * d_norm + w_logppl * log_ppl)
 *
 * Если JSON отсутствует — isAvailable()=false и платформа работает
 * в режиме «только BERT» (graceful degradation).
 */
@Slf4j
@Component
public class EnsembleCalibration {

    private static final double EPS = 1e-6;

    private final ModelResourceLoader loader;
    private final String calibrationPath;

    private double pplW0, pplWDnorm, pplWLogppl;
    private double ensW0, ensWBertLogit, ensWDnorm, ensWLogppl;
    private boolean available = false;

    public EnsembleCalibration(
            ModelResourceLoader loader,
            @Value("${ml.essay.ensemble-path:classpath:models/essay_ensemble.json}") String calibrationPath) {
        this.loader = loader;
        this.calibrationPath = calibrationPath;
    }

    @PostConstruct
    public void init() {
        try {
            byte[] bytes = loader.loadBytesOrNull(calibrationPath);
            if (bytes == null) {
                log.warn("Ensemble calibration not found ({}) - BERT-only mode", calibrationPath);
                return;
            }
            JsonNode root = new ObjectMapper().readTree(bytes);
            JsonNode ppl = root.get("ppl_channel");
            JsonNode ens = root.get("ensemble");
            this.pplW0 = ppl.get("w0").asDouble();
            this.pplWDnorm = ppl.get("w_dnorm").asDouble();
            this.pplWLogppl = ppl.get("w_logppl").asDouble();
            this.ensW0 = ens.get("w0").asDouble();
            this.ensWBertLogit = ens.get("w_bert_logit").asDouble();
            this.ensWDnorm = ens.get("w_dnorm").asDouble();
            this.ensWLogppl = ens.get("w_logppl").asDouble();
            this.available = true;
            log.info("EnsembleCalibration ready: {} (lm={})", calibrationPath,
                    root.path("lm").asText("?"));
        } catch (Exception e) {
            log.error("EnsembleCalibration init failed: {}", e.getMessage());
            this.available = false;
        }
    }

    public boolean isAvailable() {
        return available;
    }

    /** P(ai) только по perplexity-каналу — для отображения/фолбэка. */
    public double pplProbability(double dNorm, double logPpl) {
        return sigmoid(pplW0 + pplWDnorm * dNorm + pplWLogppl * logPpl);
    }

    /** Итоговая вероятность ансамбля BERT + perplexity-канал. */
    public double ensembleProbability(double pBert, double dNorm, double logPpl) {
        return sigmoid(ensW0 + ensWBertLogit * logit(pBert) + ensWDnorm * dNorm + ensWLogppl * logPpl);
    }

    static double logit(double p) {
        double q = Math.min(1 - EPS, Math.max(EPS, p));
        return Math.log(q / (1 - q));
    }

    static double sigmoid(double z) {
        return 1.0 / (1.0 + Math.exp(-z));
    }
}
