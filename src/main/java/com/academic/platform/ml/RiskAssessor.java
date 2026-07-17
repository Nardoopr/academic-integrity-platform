package com.academic.platform.ml;

import com.academic.platform.config.DetectionPolicy;
import com.academic.platform.dto.RiskAssessment;
import com.academic.platform.dto.RiskAssessment.RiskFactor;
import com.academic.platform.model.AssignmentType;
import com.academic.platform.model.Submission;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/**
 * Сводит разрозненные сигналы целостности в один прозрачный риск-скор.
 *
 * Принцип: модель — основной сигнал; поведение (вставка, время) и метаданные
 * документа лишь смещают оценку и всегда показываются как объяснимые факторы.
 * Веса — эвристические (первая версия), специально подобраны так, чтобы один
 * лишь факт вставки (легальный черновик в Word) не давал ложного «высокого
 * риска» без подтверждения со стороны модели.
 */
@Component("riskAssessor")
public class RiskAssessor {

    private final DetectionPolicy policy;

    public RiskAssessor(DetectionPolicy policy) {
        this.policy = policy;
    }

    private static String domainOf(Submission s) {
        return (s.getAssignment() != null && s.getAssignment().getType() == AssignmentType.CODE)
                ? "code" : "essay";
    }

    public RiskAssessment assess(Submission s) {
        List<RiskFactor> factors = new ArrayList<>();
        double risk = 0;

        // 1) Модель — основной сигнал
        Integer ai = s.getAiWrittenPercent();
        if (ai != null) {
            risk = ai;
            int decide = policy.decisionPercent(domainOf(s));   // порог по домену работы
            if (ai >= decide) factors.add(new RiskFactor("high", "Модель: высокая вероятность ИИ (" + ai + "%)"));
            else if (ai >= decide / 2) factors.add(new RiskFactor("medium", "Модель: смешанные признаки (" + ai + "%)"));
            else factors.add(new RiskFactor("low", "Модель: похоже на самостоятельную работу (" + ai + "%)"));
        } else {
            factors.add(new RiskFactor("info", "Модель недоступна — оценка только по поведению"));
        }

        // 2) Телеметрия процесса написания
        Integer pp = s.getPastedPercent();
        if (pp != null) {
            if (pp >= 80) { risk += 25; factors.add(new RiskFactor("high", "Почти весь текст вставлен (" + pp + "%)")); }
            else if (pp >= 40) { risk += 10; factors.add(new RiskFactor("medium", "Заметная доля вставки (" + pp + "%)")); }
            else { factors.add(new RiskFactor("low", "Набрано вручную (вставка " + pp + "%)")); }
        }
        if (s.getActiveMs() != null && s.getContent() != null
                && s.getContent().length() >= 400 && s.getActiveMs() / 1000 < 30) {
            risk += 15;
            factors.add(new RiskFactor("high", "Объёмная работа создана за " + (s.getActiveMs() / 1000) + " с"));
        }

        // 3) Метаданные загруженного документа
        if (s.getSourceFileName() != null) {
            if (s.getDocAuthor() == null) {
                risk += 8;
                factors.add(new RiskFactor("medium", "В файле не указан автор"));
            }
            if (s.getDocEditMinutes() != null && s.getDocEditMinutes() == 0) {
                risk += 8;
                factors.add(new RiskFactor("medium", "Нулевое время правок в документе"));
            }
        }

        int score = (int) Math.round(Math.max(0, Math.min(100, risk)));
        String level = score >= 70 ? "high" : (score >= 40 ? "medium" : "low");
        return new RiskAssessment(score, level, factors);
    }
}
