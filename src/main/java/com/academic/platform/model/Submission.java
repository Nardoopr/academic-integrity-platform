package com.academic.platform.model;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "submissions")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Submission {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "student_id", nullable = false)
    @ToString.Exclude
    private User student;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assignment_id", nullable = false)
    @ToString.Exclude
    private Assignment assignment;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String content; // текст эссе или код

    private LocalDateTime submittedAt;

    // Результаты AI проверки
    private Integer aiScore;           // оценка 0-100
    private Integer aiWrittenPercent;  // % что написано ИИ

    @Column(columnDefinition = "TEXT")
    private String aiFeedback;         // комментарий AI

    // Финальная оценка от учителя
    private Integer finalScore;

    @Column(columnDefinition = "TEXT")
    private String teacherComment;
    // Добавь в конец класса Submission
    @Column(columnDefinition = "TEXT")
    private String aiIndicators;      // признаки что написано AI

    @Column(columnDefinition = "TEXT")
    private String humanIndicators;   // признаки что написано человеком

    @Column(columnDefinition = "TEXT")
    private String aiRecommendation;  // рекомендация учителю

    @Column(columnDefinition = "TEXT")
    private String aiSpansJson;       // JSON-массив DetectionSpan для подсветки

    // ── Data flywheel: метка преподавателя для дообучения моделей ──
    @Enumerated(EnumType.STRING)
    private TeacherVerdict teacherVerdict;   // истинная метка (AI/HUMAN/MIXED/UNSURE)

    private LocalDateTime verdictAt;          // когда преподаватель выставил вердикт

    private String modelVersion;              // какая версия модели сделала предсказание
}