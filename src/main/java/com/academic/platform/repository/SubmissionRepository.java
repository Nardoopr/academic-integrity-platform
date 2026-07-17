package com.academic.platform.repository;

import com.academic.platform.model.AssignmentType;
import com.academic.platform.model.Submission;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface SubmissionRepository extends JpaRepository<Submission, Long> {
    List<Submission> findByStudentId(Long studentId);
    List<Submission> findByAssignmentId(Long assignmentId);
    Optional<Submission> findByStudentIdAndAssignmentId(Long studentId, Long assignmentId);

    /** Тексты прошлых работ студента данного типа (для канала авторства). */
    @Query("""
            select s.content from Submission s
            where s.student.id = :studentId
              and s.assignment.type = :type
              and s.assignment.id <> :excludeAssignmentId
            order by s.submittedAt desc""")
    List<String> findPriorContents(@Param("studentId") Long studentId,
                                   @Param("type") AssignmentType type,
                                   @Param("excludeAssignmentId") Long excludeAssignmentId,
                                   Pageable pageable);

    // ── Data flywheel: размеченные преподавателем работы для дообучения ──
    List<Submission> findByTeacherVerdictIsNotNull();
    long countByTeacherVerdictIsNotNull();
}