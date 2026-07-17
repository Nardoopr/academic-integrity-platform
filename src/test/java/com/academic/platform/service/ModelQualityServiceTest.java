package com.academic.platform.service;

import com.academic.platform.config.DetectionPolicy;
import com.academic.platform.dto.ModelQuality;
import com.academic.platform.model.Submission;
import com.academic.platform.model.TeacherVerdict;
import com.academic.platform.repository.SubmissionRepository;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Юнит-тест арифметики качества модели — без Spring-контекста и БД,
 * репозиторий замокан. Проверяет матрицу ошибок и метрики на крафтовых метках.
 */
class ModelQualityServiceTest {

    private final SubmissionRepository repo = mock(SubmissionRepository.class);
    // порог решения 0.80 (essay/code; в тестах работы без assignment → домен essay)
    private final ModelQualityService service = new ModelQualityService(repo, new DetectionPolicy(0.80, 0.80));

    private static Submission labeled(Integer predicted, TeacherVerdict verdict) {
        return Submission.builder()
                .aiWrittenPercent(predicted)
                .teacherVerdict(verdict)
                .content("some sample content for the snippet column")
                .build();
    }

    @Test
    void computesConfusionMatrixAndMetrics() {
        when(repo.findByTeacherVerdictIsNotNull()).thenReturn(List.of(
                labeled(90, TeacherVerdict.AI),     // TP
                labeled(80, TeacherVerdict.HUMAN),  // FP (ложное обвинение)
                labeled(10, TeacherVerdict.HUMAN),  // TN
                labeled(20, TeacherVerdict.AI),     // FN (пропуск ИИ)
                labeled(null, TeacherVerdict.AI),   // нет предсказания — не оценивается
                labeled(95, TeacherVerdict.MIXED),  // вне бинарной оценки
                labeled(5, TeacherVerdict.UNSURE)   // вне бинарной оценки
        ));

        ModelQuality mq = service.compute();

        assertThat(mq.totalLabeled()).isEqualTo(7);
        assertThat(mq.evaluable()).isEqualTo(4);
        assertThat(mq.mixedOrUnsure()).isEqualTo(2);
        assertThat(mq.tp()).isEqualTo(1);
        assertThat(mq.fp()).isEqualTo(1);
        assertThat(mq.tn()).isEqualTo(1);
        assertThat(mq.fn()).isEqualTo(1);
        assertThat(mq.agreementPct()).isEqualTo(50); // (TP+TN)/evaluable
        assertThat(mq.precisionPct()).isEqualTo(50); // TP/(TP+FP)
        assertThat(mq.recallPct()).isEqualTo(50);    // TP/(TP+FN)
        assertThat(mq.recent()).hasSize(7);
    }

    @Test
    void handlesNoLabels() {
        when(repo.findByTeacherVerdictIsNotNull()).thenReturn(List.of());

        ModelQuality mq = service.compute();

        assertThat(mq.totalLabeled()).isZero();
        assertThat(mq.evaluable()).isZero();
        assertThat(mq.agreementPct()).isNull();
        assertThat(mq.precisionPct()).isNull();
        assertThat(mq.recent()).isEmpty();
    }

    @Test
    void appliesConfiguredDecisionThreshold() {
        // порог из DetectionPolicy(0.80): ровно на 80% — «модель: ИИ», 79% — нет
        when(repo.findByTeacherVerdictIsNotNull()).thenReturn(List.of(
                labeled(80, TeacherVerdict.AI),     // TP (80 >= 80)
                labeled(79, TeacherVerdict.HUMAN)   // TN (79 < 80)
        ));

        ModelQuality mq = service.compute();

        assertThat(mq.tp()).isEqualTo(1);
        assertThat(mq.tn()).isEqualTo(1);
        assertThat(mq.fp()).isZero();
        assertThat(mq.fn()).isZero();
        assertThat(mq.agreementPct()).isEqualTo(100);
    }
}
