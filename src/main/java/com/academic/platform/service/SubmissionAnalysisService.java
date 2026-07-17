package com.academic.platform.service;

import com.academic.platform.dto.DetectionResult;
import com.academic.platform.model.AssignmentType;
import com.academic.platform.model.Submission;
import com.academic.platform.repository.SubmissionRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Фасад для ML-анализа студенческих работ.
 * Делегирует:
 *  - ансамбль DistilBERT + GPT-2 perplexity (ONNX) для английских эссе
 *  - TF-IDF + LogisticRegression (ONNX) для Python-кода
 *  - канал авторства (Burrows' Delta) — согласованность со стилем
 *    прошлых работ студента, advisory-сигнал
 *
 * Если модель недоступна (файл .onnx ещё не обучен) — сабмишн сохраняется
 * с пустыми AI-полями, это корректно отображается в шаблонах.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SubmissionAnalysisService {

    /** Сколько прошлых работ берём для сравнения стиля. */
    private static final int PRIOR_LIMIT = 5;
    private static final int LOW_CONSISTENCY = 30;

    // Версии моделей — стампятся в сабмишн для трассируемости предсказаний
    // (нужно для data flywheel: champion/challenger, отслеживание дрейфа).
    static final String ESSAY_MODEL_VERSION = "essay_v4_ens";
    static final String CODE_MODEL_VERSION = "code_v1";

    private final EssayEnsembleService essayEnsemble;
    private final CodeDetectorService codeDetector;
    private final AuthorshipService authorshipService;
    private final SubmissionRepository submissionRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public void analyze(Submission submission) {
        try {
            boolean essay = submission.getAssignment().getType() == AssignmentType.ESSAY;
            DetectionResult result = essay
                    ? essayEnsemble.analyze(submission.getContent())
                    : codeDetector.analyze(submission.getContent());

            if (result == null) {
                return;
            }

            submission.setModelVersion(essay ? ESSAY_MODEL_VERSION : CODE_MODEL_VERSION);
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

            if (essay && result.getAiWrittenPercent() != null) {
                assessAuthorship(submission);
            }
        } catch (Exception e) {
            log.error("ML analysis error: {}", e.getMessage());
            // AI-поля остаются null — шаблоны корректно показывают «Ожидается...»
        }
    }

    /**
     * Канал авторства: сравнение со стилем прошлых эссе студента.
     * Молчит (поле null) при недостатке истории — это не сигнал.
     */
    private void assessAuthorship(Submission submission) {
        try {
            if (!authorshipService.isAvailable() || submission.getStudent() == null
                    || submission.getAssignment() == null) {
                return;
            }
            List<String> priors = submissionRepository.findPriorContents(
                    submission.getStudent().getId(),
                    AssignmentType.ESSAY,
                    submission.getAssignment().getId(),
                    PageRequest.of(0, PRIOR_LIMIT));
            AuthorshipService.AuthorshipResult ar =
                    authorshipService.assess(submission.getContent(), priors);
            if (ar == null) {
                return;
            }
            int pct = (int) Math.round(ar.pSameAuthor() * 100);
            submission.setStyleConsistencyPercent(pct);
            if (pct <= LOW_CONSISTENCY && submission.getAiWrittenPercent() != null
                    && submission.getAiWrittenPercent() >= 40) {
                submission.setAiRecommendation(submission.getAiRecommendation()
                        + " Стиль работы заметно отличается от " + ar.priorCount()
                        + " предыдущих работ студента — дополнительный повод для устной проверки.");
            }
        } catch (Exception e) {
            log.warn("Authorship assessment error: {}", e.getMessage());
        }
    }
}
