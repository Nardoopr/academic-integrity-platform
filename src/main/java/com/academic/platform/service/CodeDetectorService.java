package com.academic.platform.service;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import com.academic.platform.config.DetectionPolicy;
import com.academic.platform.dto.DetectionResult;
import com.academic.platform.ml.FeedbackMessages;
import com.academic.platform.ml.ModelResourceLoader;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.Map;

@Slf4j
@Service
public class CodeDetectorService {

    private static final String INPUT_NAME = "code_input";

    private final ModelResourceLoader loader;
    private final DetectionPolicy policy;
    private final String modelPath;

    private OrtEnvironment env;
    private OrtSession session;
    private String probabilitiesOutput;
    private boolean available = false;

    public CodeDetectorService(
            ModelResourceLoader loader,
            DetectionPolicy policy,
            @Value("${ml.code.model-path}") String modelPath) {
        this.loader = loader;
        this.policy = policy;
        this.modelPath = modelPath;
    }

    @PostConstruct
    public void init() {
        try {
            byte[] modelBytes = loader.loadBytesOrNull(modelPath);
            if (modelBytes == null) {
                log.warn("Code model not found ({}) - code detector disabled", modelPath);
                return;
            }
            this.env = OrtEnvironment.getEnvironment();
            this.session = env.createSession(modelBytes, new OrtSession.SessionOptions());

            var outputNames = session.getOutputInfo().keySet();
            this.probabilitiesOutput = outputNames.stream()
                    .filter(name -> name.toLowerCase().contains("prob"))
                    .findFirst()
                    .orElseGet(() -> outputNames.stream()
                            .reduce((a, b) -> b)
                            .orElse("probabilities"));
            this.available = true;
            log.info("CodeDetectorService ready: {} (output={})", modelPath, probabilitiesOutput);
        } catch (Throwable t) {
            log.error("CodeDetectorService init failed: {}", t.getMessage());
            this.available = false;
        }
    }

    public boolean isAvailable() {
        return available;
    }

    public DetectionResult analyze(String code) {
        if (!available || code == null || code.isBlank()) {
            return null;
        }
        try {
            String[][] input = new String[][]{{code}};
            try (OnnxTensor tensor = OnnxTensor.createTensor(env, input)) {
                Map<String, OnnxTensor> inputs = Map.of(INPUT_NAME, tensor);
                try (OrtSession.Result result = session.run(inputs)) {
                    Object probsValue = result.get(probabilitiesOutput)
                            .orElse(result.get(0))
                            .getValue();
                    double aiProb = extractAiProbability(probsValue);
                    return FeedbackMessages.build(aiProb, "code", policy.decisionPercent("code"));
                }
            }
        } catch (Throwable t) {
            log.error("Code inference error: {}", t.getMessage());
            return null;
        }
    }

    @SuppressWarnings("unchecked")
    private static double extractAiProbability(Object value) {
        if (value instanceof float[][] arr && arr.length > 0 && arr[0].length >= 2) {
            return arr[0][1];
        }
        if (value instanceof double[][] arr && arr.length > 0 && arr[0].length >= 2) {
            return arr[0][1];
        }
        if (value instanceof long[] arr && arr.length > 0) {
            return arr[0] == 1 ? 1.0 : 0.0;
        }
        throw new IllegalStateException("Unexpected ONNX output format: " + value.getClass());
    }

    @PreDestroy
    public void close() {
        try {
            if (session != null) session.close();
        } catch (Exception ignored) {
        }
    }
}
