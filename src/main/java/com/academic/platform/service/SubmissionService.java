package com.academic.platform.service;

import com.academic.platform.dto.DocumentExtraction;
import com.academic.platform.dto.SubmissionProvenance;
import com.academic.platform.model.*;
import com.academic.platform.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class SubmissionService {

    private final SubmissionRepository submissionRepository;
    private final AssignmentRepository assignmentRepository;
    private final UserRepository userRepository;
    private final SubmissionAnalysisService analysisService;

    @Transactional
    public Submission submitWork(Long studentId, Long assignmentId, String content) {
        return submitWork(studentId, assignmentId, content, null);
    }

    @Transactional
    public Submission submitWork(Long studentId, Long assignmentId, String content,
                                 SubmissionProvenance provenance) {
        return submitWork(studentId, assignmentId, content, provenance, null);
    }

    @Transactional
    public Submission submitWork(Long studentId, Long assignmentId, String content,
                                 SubmissionProvenance provenance, DocumentExtraction document) {
        User student = userRepository.findById(studentId)
                .orElseThrow(() -> new RuntimeException("Студент не найден"));

        Assignment assignment = assignmentRepository.findById(assignmentId)
                .orElseThrow(() -> new RuntimeException("Задание не найдено"));

        // Проверяем не сдавал ли уже
        submissionRepository.findByStudentIdAndAssignmentId(studentId, assignmentId)
                .ifPresent(s -> { throw new RuntimeException("Работа уже сдана"); });

        Submission.SubmissionBuilder builder = Submission.builder()
                .student(student)
                .assignment(assignment)
                .content(content)
                .submittedAt(LocalDateTime.now());

        if (provenance != null) {
            builder.pasteEventCount(provenance.pasteEventCount())
                    .pastedChars(provenance.pastedChars())
                    .largestPasteChars(provenance.largestPasteChars())
                    .typedChars(provenance.typedChars())
                    .correctionCount(provenance.correctionCount())
                    .activeMs(provenance.activeMs());
        }

        if (document != null) {
            builder.sourceFileName(document.fileName())
                    .sourceFormat(document.format())
                    .docAuthor(document.author())
                    .docApplication(document.application())
                    .docEditMinutes(document.editMinutes())
                    .docRevisions(document.revisions());
        }

        Submission submission = builder.build();

        // Сохраняем сначала — получаем id, attach к persistence context
        submission = submissionRepository.save(submission);

        // ML-анализ заполняет AI-поля в том же транзакционном контексте;
        // благодаря @Transactional изменения будут flushed автоматически.
        analysisService.analyze(submission);

        return submission;
    }
}