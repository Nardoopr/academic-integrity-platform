package com.academic.platform.service;

import com.academic.platform.dto.DetectionResult;
import com.academic.platform.model.AssignmentType;
import com.academic.platform.model.Submission;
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

    private final EssayDetectorService essayDetector;
    private final CodeDetectorService codeDetector;

    public void analyze(Submission submission) {
        try {
            DetectionResult result = submission.getAssignment().getType() == AssignmentType.ESSAY
                    ? essayDetector.analyze(submission.getContent())
                    : codeDetector.analyze(submission.getContent());

            if (result == null) {
                return;
            }

            submission.setAiScore(result.getQualityScore());
            submission.setAiWrittenPercent(result.getAiWrittenPercent());
            submission.setAiFeedback(result.getFeedback());
            submission.setAiIndicators(result.getAiIndicators());
            submission.setHumanIndicators(result.getHumanIndicators());
            submission.setAiRecommendation(result.getRecommendation());
        } catch (Exception e) {
            log.error("ML analysis error: {}", e.getMessage());
            // AI-поля остаются null — шаблоны корректно показывают «Ожидается...»
        }
    }
}
