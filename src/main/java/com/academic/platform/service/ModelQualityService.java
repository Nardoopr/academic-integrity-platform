package com.academic.platform.service;

import com.academic.platform.config.DetectionPolicy;
import com.academic.platform.dto.ModelQuality;
import com.academic.platform.dto.ModelQuality.LabeledExample;
import com.academic.platform.model.AssignmentType;
import com.academic.platform.model.Submission;
import com.academic.platform.model.TeacherVerdict;
import com.academic.platform.repository.SubmissionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Считает качество детектора по накопленным вердиктам преподавателей —
 * первый реальный виток «модель улучшается со временем».
 */
@Service
@RequiredArgsConstructor
public class ModelQualityService {

    private static final int RECENT_LIMIT = 25;

    private final SubmissionRepository submissionRepository;
    private final DetectionPolicy policy;

    public ModelQuality compute() {
        List<Submission> labeled = submissionRepository.findByTeacherVerdictIsNotNull();

        int tp = 0, fp = 0, tn = 0, fn = 0;
        long mixed = 0;
        for (Submission s : labeled) {
            TeacherVerdict v = s.getTeacherVerdict();
            if (v == TeacherVerdict.MIXED || v == TeacherVerdict.UNSURE) {
                mixed++;
                continue;
            }
            Integer pred = s.getAiWrittenPercent();
            if (pred == null) continue; // нет предсказания модели — не оцениваем
            boolean modelAi = pred >= policy.decisionPercent(domainOf(s));
            boolean truthAi = v == TeacherVerdict.AI;
            if (modelAi && truthAi) tp++;
            else if (modelAi) fp++;
            else if (!truthAi) tn++;
            else fn++;
        }

        int evaluable = tp + fp + tn + fn;
        Integer agreement = evaluable == 0 ? null : pct(tp + tn, evaluable);
        Integer precision = (tp + fp) == 0 ? null : pct(tp, tp + fp);
        Integer recall = (tp + fn) == 0 ? null : pct(tp, tp + fn);

        List<LabeledExample> recent = labeled.stream()
                .sorted(Comparator.comparing(
                        (Submission s) -> s.getVerdictAt() == null ? LocalDateTime.MIN : s.getVerdictAt())
                        .reversed())
                .limit(RECENT_LIMIT)
                .map(this::toExample)
                .collect(Collectors.toList());

        return new ModelQuality(labeled.size(), evaluable, mixed, tp, fp, tn, fn,
                agreement, precision, recall, recent);
    }

    private LabeledExample toExample(Submission s) {
        TeacherVerdict v = s.getTeacherVerdict();
        Integer pred = s.getAiWrittenPercent();
        boolean binary = v == TeacherVerdict.AI || v == TeacherVerdict.HUMAN;
        boolean agreed = binary && pred != null
                && (pred >= policy.decisionPercent(domainOf(s))) == (v == TeacherVerdict.AI);
        String content = s.getContent() == null ? "" : s.getContent();
        String snippet = content.length() > 90 ? content.substring(0, 90) + "…" : content;
        return new LabeledExample(s.getId(), s.getModelVersion(), pred,
                v == null ? null : v.name(), agreed, snippet);
    }

    private static Integer pct(int part, int whole) {
        return (int) Math.round(part * 100.0 / whole);
    }

    private static String domainOf(Submission s) {
        return (s.getAssignment() != null && s.getAssignment().getType() == AssignmentType.CODE)
                ? "code" : "essay";
    }
}
