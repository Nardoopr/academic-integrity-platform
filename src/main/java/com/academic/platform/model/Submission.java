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

    // Канал авторства: стилистическая согласованность с прошлыми работами
    // студента (Burrows' Delta), 0-100. null = недостаточно истории.
    private Integer styleConsistencyPercent;

    // ── Data flywheel: метка преподавателя для дообучения моделей ──
    @Enumerated(EnumType.STRING)
    private TeacherVerdict teacherVerdict;   // истинная метка (AI/HUMAN/MIXED/UNSURE)

    private LocalDateTime verdictAt;          // когда преподаватель выставил вердикт

    private String modelVersion;              // какая версия модели сделала предсказание

    // ── Provenance: телеметрия процесса написания (поведенческий сигнал) ──
    private Integer pasteEventCount;   // сколько раз вставляли из буфера
    private Integer pastedChars;       // всего символов вставлено
    private Integer largestPasteChars; // самая большая одиночная вставка
    private Integer typedChars;        // символов набрано вручную
    private Integer correctionCount;   // правок (backspace/delete)
    private Long activeMs;             // активное время редактирования, мс

    // ── Provenance: метаданные загруженного документа (если сдавали файлом) ──
    private String sourceFileName;     // имя файла
    private String sourceFormat;       // PDF / DOCX / ODT / TXT ...
    private String docAuthor;          // автор из метаданных документа
    private String docApplication;     // приложение-создатель
    private Integer docEditMinutes;    // суммарное время редактирования, мин
    private Integer docRevisions;      // число ревизий

    /** Доля вставленного текста, % (null если телеметрии нет). Не персистится. */
    public Integer getPastedPercent() {
        if (pasteEventCount == null) return null;
        int pasted = pastedChars == null ? 0 : pastedChars;
        int typed = typedChars == null ? 0 : typedChars;
        int total = pasted + typed;
        if (total <= 0) return 0;
        return (int) Math.round(pasted * 100.0 / total);
    }
}