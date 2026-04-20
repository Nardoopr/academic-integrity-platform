package com.academic.platform.service;

import ai.djl.huggingface.tokenizers.Encoding;
import ai.djl.huggingface.tokenizers.HuggingFaceTokenizer;
import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import com.academic.platform.dto.DetectionResult;
import com.academic.platform.ml.FeedbackMessages;
import com.academic.platform.ml.ModelResourceLoader;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.LongBuffer;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

@Slf4j
@Service
public class EssayDetectorService {

    private static final int MAX_LENGTH = 256;

    private final ModelResourceLoader loader;
    private final String modelPath;
    private final String tokenizerPath;

    private OrtEnvironment env;
    private OrtSession session;
    private HuggingFaceTokenizer tokenizer;
    private boolean available = false;

    public EssayDetectorService(
            ModelResourceLoader loader,
            @Value("${ml.essay.model-path}") String modelPath,
            @Value("${ml.essay.tokenizer-path}") String tokenizerPath) {
        this.loader = loader;
        this.modelPath = modelPath;
        this.tokenizerPath = tokenizerPath;
    }

    @PostConstruct
    public void init() {
        try {
            byte[] modelBytes = loader.loadBytesOrNull(modelPath);
            if (modelBytes == null) {
                log.warn("Essay model not found ({}) - essay detector disabled", modelPath);
                return;
            }
            Path tokenizerDir = loader.extractTokenizerDir(tokenizerPath, "essay-tokenizer-");
            if (tokenizerDir == null) {
                log.warn("Essay tokenizer not found ({}) - essay detector disabled", tokenizerPath);
                return;
            }

            this.env = OrtEnvironment.getEnvironment();
            this.session = env.createSession(modelBytes, new OrtSession.SessionOptions());
            this.tokenizer = HuggingFaceTokenizer.newInstance(tokenizerDir);
            this.available = true;
            log.info("EssayDetectorService ready: {}", modelPath);
        } catch (Throwable t) {
            log.error("EssayDetectorService init failed: {}", t.getMessage());
            this.available = false;
        }
    }

    public boolean isAvailable() {
        return available;
    }

    public DetectionResult analyze(String text) {
        if (!available || text == null || text.isBlank()) {
            return null;
        }
        try {
            Encoding encoding = tokenizer.encode(text);
            long[] ids = encoding.getIds();
            long[] attention = encoding.getAttentionMask();

            int seqLen = Math.min(ids.length, MAX_LENGTH);
            long[] idsTrim = new long[seqLen];
            long[] attnTrim = new long[seqLen];
            System.arraycopy(ids, 0, idsTrim, 0, seqLen);
            System.arraycopy(attention, 0, attnTrim, 0, seqLen);

            long[] shape = new long[]{1, seqLen};

            try (OnnxTensor idsTensor = OnnxTensor.createTensor(env, LongBuffer.wrap(idsTrim), shape);
                 OnnxTensor attnTensor = OnnxTensor.createTensor(env, LongBuffer.wrap(attnTrim), shape)) {

                Map<String, OnnxTensor> inputs = new HashMap<>();
                inputs.put("input_ids", idsTensor);
                inputs.put("attention_mask", attnTensor);

                try (OrtSession.Result result = session.run(inputs)) {
                    float[][] logits = (float[][]) result.get(0).getValue();
                    double aiProb = softmaxAiProbability(logits[0]);
                    return FeedbackMessages.build(aiProb, "essay");
                }
            }
        } catch (Throwable t) {
            log.error("Essay inference error: {}", t.getMessage());
            return null;
        }
    }

    private static double softmaxAiProbability(float[] logits) {
        float max = Math.max(logits[0], logits[1]);
        double e0 = Math.exp(logits[0] - max);
        double e1 = Math.exp(logits[1] - max);
        return e1 / (e0 + e1);
    }

    @PreDestroy
    public void close() {
        try {
            if (session != null) session.close();
            if (tokenizer != null) tokenizer.close();
        } catch (Exception ignored) {
        }
    }
}
