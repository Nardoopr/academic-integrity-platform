package com.academic.platform.service;

import com.academic.platform.config.DetectionPolicy;
import com.academic.platform.dto.DetectionResult;
import com.academic.platform.ml.EnsembleCalibration;
import com.academic.platform.ml.FeedbackMessages;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Двухканальная детекция эссе:
 *   канал 1 — стиль (fine-tuned DistilBERT, chunk-and-aggregate);
 *   канал 2 — статистика токенов (GPT-2 perplexity / Fast-DetectGPT discrepancy).
 * Итог — калиброванная логистическая комбинация (essay_ensemble.json).
 *
 * Каналы ортогональны: формальный человеческий текст стилистически похож на ИИ
 * (ложный сигнал BERT), но перплексия у него человеческая — и наоборот,
 * «хуманизированный» ИИ-текст меняет стиль, но не статистику предсказуемости.
 *
 * Graceful degradation: без GPT-2-модели или калибровки возвращается
 * результат BERT-канала как раньше.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class EssayEnsembleService {

    /** Расхождение каналов, после которого честно предупреждаем учителя. */
    private static final double DISAGREEMENT_THRESHOLD = 0.5;

    private final EssayDetectorService essayDetector;
    private final PerplexityDetectorService perplexityDetector;
    private final EnsembleCalibration calibration;
    private final DetectionPolicy policy;

    public boolean isAvailable() {
        return essayDetector.isAvailable();
    }

    public DetectionResult analyze(String text) {
        DetectionResult bert = essayDetector.analyzeDetailed(text);
        // null (модель недоступна/пустой текст) или языковой гейт — пробрасываем как есть
        if (bert == null || bert.getRawAiProbability() == null) {
            return bert;
        }
        if (!perplexityDetector.isAvailable() || !calibration.isAvailable()) {
            return bert;
        }

        PerplexityDetectorService.PerplexityStats stats = perplexityDetector.analyze(text);
        if (stats == null) {
            return bert; // короткий текст/ошибка канала — остаёмся на BERT
        }

        double pBert = bert.getRawAiProbability();
        double pPpl = calibration.pplProbability(stats.dNorm(), stats.logPpl());
        double pFinal = calibration.ensembleProbability(pBert, stats.dNorm(), stats.logPpl());

        DetectionResult combined = FeedbackMessages.build(pFinal, "essay", policy.decisionPercent("essay"));
        combined.setSpans(bert.getSpans());
        combined.setAiIndicators(combined.getAiIndicators()
                + " Каналы: стиль (BERT) " + Math.round(pBert * 100)
                + "%, статистика токенов (GPT-2) " + Math.round(pPpl * 100) + "%.");
        if (Math.abs(pBert - pPpl) >= DISAGREEMENT_THRESHOLD) {
            combined.setRecommendation(combined.getRecommendation()
                    + " Внимание: каналы детекции расходятся — итоговая оценка менее надёжна, "
                    + "приоритет за ручной проверкой.");
        }
        log.debug("Ensemble: bert={}, ppl={}, final={}", pBert, pPpl, pFinal);
        return combined;
    }
}
