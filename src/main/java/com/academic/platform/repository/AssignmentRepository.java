package com.academic.platform.repository;

import com.academic.platform.model.Assignment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AssignmentRepository extends JpaRepository<Assignment, Long> {
    List<Assignment> findByGroupId(Long groupId);
    List<Assignment> findByTeacherId(Long teacherId);
    List<Assignment> findByGroupIdAndSubject(Long groupId, String subject);
}