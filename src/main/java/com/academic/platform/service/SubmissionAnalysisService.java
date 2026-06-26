package com.academic.platform.service;

import com.academic.platform.dto.DetectionResult;
import com.academic.platform.model.AssignmentType;
import com.academic.platform.model.Submission;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Фасад для ML-анализа студенческих работ.
 * Делегирует:
 *  - DistilBERT (ONNX) для английских эссе
 *  - TF-IDF + LogisticRegression (ONNX) для Python-кода
 *
 * Если модель недоступна (файл .onnx ещё не обучен) — сабмишн сохраняется
 * с пустыми AI-полями, это корректно отображается в шаблонах.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SubmissionAnalysisService {

    // Версии моделей — стампятся в сабмишн для трассируемости предсказаний
    // (нужно для data flywheel: champion/challenger, отслеживание дрейфа).
    static final String ESSAY_MODEL_VERSION = "essay_v3";
    static final String CODE_MODEL_VERSION = "code_v1";

    private final EssayDetectorService essayDetector;
    private final CodeDetectorService codeDetector;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public void analyze(Submission submission) {
        try {
            boolean isEssay = submission.getAssignment().getType() == AssignmentType.ESSAY;
            DetectionResult result = isEssay
                    ? essayDetector.analyze(submission.getContent())
                    : codeDetector.analyze(submission.getContent());

            if (result == null) {
                return;
            }

            submission.setModelVersion(isEssay ? ESSAY_MODEL_VERSION : CODE_MODEL_VERSION);
            submission.setAiScore(result.getQualityScore());
            submission.setAiWrittenPercent(result.getAiWrittenPercent());
            submission.setAiFeedback(result.getFeedback());
            submission.setAiIndicators(result.getAiIndicators());
            submission.setHumanIndicators(result.getHumanIndicators());
            submission.setAiRecommendation(result.getRecommendation());

            if (result.getSpans() != null && !result.getSpans().isEmpty()) {
                try {
                    submission.setAiSpansJson(objectMapper.writeValueAsString(result.getSpans()));
                } catch (JsonProcessingException jpe) {
                    log.warn("Failed to serialize spans: {}", jpe.getMessage());
                }
            }
        } catch (Exception e) {
            log.error("ML analysis error: {}", e.getMessage());
            // AI-поля остаются null — шаблоны корректно показывают «Ожидается...»
        }
    }
}
