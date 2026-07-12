package com.academic.platform.service;

import ai.djl.huggingface.tokenizers.Encoding;
import ai.djl.huggingface.tokenizers.HuggingFaceTokenizer;
import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;
import com.academic.platform.ml.ModelResourceLoader;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.FloatBuffer;
import java.nio.LongBuffer;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

/**
 * Perplexity-канал детекции: GPT-2 124M (int8 ONNX) считает Fast-DetectGPT-style
 * discrepancy — насколько log-probability реальных токенов текста отклоняется
 * от ожидаемой log-probability под распределением самой LM (Bao et al., 2024).
 *
 * Сигнал по СТАТИСТИКЕ ТОКЕНОВ, ортогональный стилевому BERT-классификатору:
 * формальный человеческий текст выглядит «как ИИ» по стилю, но выбор токенов
 * у человека менее предсказуем. Математика 1:1 с калибровочным скриптом
 * ml/train/calibrate_essay_ensemble.py (fastdetect_stats).
 */
@Slf4j
@Service
public class PerplexityDetectorService {

    /** Контекст GPT-2 — жёсткий предел позиционных эмбеддингов. */
    private static final int WINDOW = 1024;
    /** Максимум окон на документ (ограничение стоимости инференса). */
    private static final int MAX_WINDOWS = 4;
    /** Меньше 16 токенов — статистика ненадёжна, канал воздерживается. */
    private static final int MIN_TOKENS = 16;

    private final ModelResourceLoader loader;
    private final String modelPath;
    private final String tokenizerPath;

    private OrtEnvironment env;
    private OrtSession session;
    private HuggingFaceTokenizer tokenizer;
    private boolean needsAttentionMask;
    private boolean needsPositionIds;
    private boolean available = false;

    public PerplexityDetectorService(
            ModelResourceLoader loader,
            @Value("${ml.perplexity.model-path:classpath:models/gpt2_lm.onnx}") String modelPath,
            @Value("${ml.perplexity.tokenizer-path:classpath:models/gpt2_tokenizer}") String tokenizerPath) {
        this.loader = loader;
        this.modelPath = modelPath;
        this.tokenizerPath = tokenizerPath;
    }

    @PostConstruct
    public void init() {
        try {
            byte[] modelBytes = loader.loadBytesOrNull(modelPath);
            if (modelBytes == null) {
                log.warn("Perplexity LM not found ({}) - channel disabled", modelPath);
                return;
            }
            Path tokenizerDir = loader.extractTokenizerDir(tokenizerPath, "gpt2-tokenizer-");
            if (tokenizerDir == null) {
                log.warn("GPT-2 tokenizer not found ({}) - channel disabled", tokenizerPath);
                return;
            }
            this.env = OrtEnvironment.getEnvironment();
            this.session = env.createSession(modelBytes, new OrtSession.SessionOptions());
            this.tokenizer = HuggingFaceTokenizer.builder()
                    .optTokenizerPath(tokenizerDir)
                    .optTruncation(false)
                    .build();
            var inputs = session.getInputInfo().keySet();
            this.needsAttentionMask = inputs.contains("attention_mask");
            this.needsPositionIds = inputs.contains("position_ids");
            this.available = true;
            log.info("PerplexityDetectorService ready: {} (inputs={})", modelPath, inputs);
        } catch (Throwable t) {
            log.error("PerplexityDetectorService init failed: {}", t.getMessage(), t);
            this.available = false;
        }
    }

    public boolean isAvailable() {
        return available;
    }

    /**
     * Токен-статистики текста, или null если канал недоступен/текст короткий.
     */
    public PerplexityStats analyze(String text) {
        if (!available || text == null || text.isBlank()) {
            return null;
        }
        try {
            Encoding enc = tokenizer.encode(text);
            long[] allIds = enc.getIds();
            if (allIds.length < MIN_TOKENS) {
                return null;
            }

            double sumActual = 0, sumMu = 0, sumVar = 0;
            int nPositions = 0;

            for (int w = 0; w < MAX_WINDOWS; w++) {
                int from = w * WINDOW;
                int to = Math.min(from + WINDOW, allIds.length);
                if (to - from < 2) break;
                long[] ids = new long[to - from];
                System.arraycopy(allIds, from, ids, 0, ids.length);

                double[] sums = scoreWindow(ids);
                sumActual += sums[0];
                sumMu += sums[1];
                sumVar += sums[2];
                nPositions += ids.length - 1;

                if (to >= allIds.length) break;
            }

            if (nPositions == 0 || sumVar <= 0) {
                return null;
            }
            double d = (sumActual - sumMu) / Math.sqrt(sumVar);
            double dNorm = d / Math.sqrt(nPositions);
            double logPpl = -sumActual / nPositions;
            if (!Double.isFinite(dNorm) || !Double.isFinite(logPpl)) {
                return null;
            }
            return new PerplexityStats(dNorm, logPpl, nPositions);
        } catch (Throwable t) {
            log.error("Perplexity inference error: {}", t.getMessage(), t);
            return null;
        }
    }

    /**
     * Один проход LM по окну. Возвращает {sum(log p(x_t)), sum(E[log p]), sum(Var[log p])}
     * по позициям 0..T-2 (строка t предсказывает токен t+1).
     */
    private double[] scoreWindow(long[] ids) throws OrtException {
        int t = ids.length;
        long[] shape = {1, t};
        Map<String, OnnxTensor> inputs = new HashMap<>();
        try {
            inputs.put("input_ids", OnnxTensor.createTensor(env, LongBuffer.wrap(ids), shape));
            if (needsAttentionMask) {
                long[] attn = new long[t];
                java.util.Arrays.fill(attn, 1L);
                inputs.put("attention_mask", OnnxTensor.createTensor(env, LongBuffer.wrap(attn), shape));
            }
            if (needsPositionIds) {
                long[] pos = new long[t];
                for (int i = 0; i < t; i++) pos[i] = i;
                inputs.put("position_ids", OnnxTensor.createTensor(env, LongBuffer.wrap(pos), shape));
            }
            try (OrtSession.Result result = session.run(inputs)) {
                OnnxTensor logitsTensor = (OnnxTensor) result.get(0);
                long[] outShape = logitsTensor.getInfo().getShape(); // [1, T, V]
                int vocab = (int) outShape[2];
                FloatBuffer fb = logitsTensor.getFloatBuffer();

                double sumActual = 0, sumMu = 0, sumVar = 0;
                float[] row = new float[vocab];
                double[] exps = new double[vocab]; // scratch: exp(v - max) переиспользуется
                for (int pos = 0; pos < t - 1; pos++) {
                    fb.position(pos * vocab);
                    fb.get(row, 0, vocab);

                    double max = Double.NEGATIVE_INFINITY;
                    for (float v : row) if (v > max) max = v;
                    double sumExp = 0;
                    for (int j = 0; j < vocab; j++) {
                        double e = Math.exp(row[j] - max);
                        exps[j] = e;
                        sumExp += e;
                    }
                    double lse = max + Math.log(sumExp);

                    double mu = 0, m2 = 0;
                    for (int j = 0; j < vocab; j++) {
                        double lp = row[j] - lse;
                        double p = exps[j] / sumExp;
                        mu += p * lp;
                        m2 += p * lp * lp;
                    }
                    sumActual += row[(int) ids[pos + 1]] - lse;
                    sumMu += mu;
                    sumVar += m2 - mu * mu;
                }
                return new double[]{sumActual, sumMu, sumVar};
            }
        } finally {
            inputs.values().forEach(OnnxTensor::close);
        }
    }

    @PreDestroy
    public void close() {
        try {
            if (session != null) session.close();
            if (tokenizer != null) tokenizer.close();
        } catch (Exception ignored) {
        }
    }

    /**
     * @param dNorm     Fast-DetectGPT discrepancy, нормированная на sqrt(T)
     * @param logPpl    средний -log p(x_t) на токен (перплексия = exp(logPpl))
     * @param nPositions число оценённых позиций
     */
    public record PerplexityStats(double dNorm, double logPpl, int nPositions) {}
}
