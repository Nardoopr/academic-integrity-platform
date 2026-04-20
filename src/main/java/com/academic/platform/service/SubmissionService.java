package com.academic.platform.service;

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
        User student = userRepository.findById(studentId)
                .orElseThrow(() -> new RuntimeException("Студент не найден"));

        Assignment assignment = assignmentRepository.findById(assignmentId)
                .orElseThrow(() -> new RuntimeException("Задание не найдено"));

        // Проверяем не сдавал ли уже
        submissionRepository.findByStudentIdAndAssignmentId(studentId, assignmentId)
                .ifPresent(s -> { throw new RuntimeException("Работа уже сдана"); });

        Submission submission = Submission.builder()
                .student(student)
                .assignment(assignment)
                .content(content)
                .submittedAt(LocalDateTime.now())
                .build();

        // Сохраняем сначала — получаем id, attach к persistence context
        submission = submissionRepository.save(submission);

        // ML-анализ заполняет AI-поля в том же транзакционном контексте;
        // благодаря @Transactional изменения будут flushed автоматически.
        analysisService.analyze(submission);

        return submission;
    }
}