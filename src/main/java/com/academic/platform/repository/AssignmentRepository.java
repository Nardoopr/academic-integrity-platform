package com.academic.platform.repository;

import com.academic.platform.model.Assignment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface AssignmentRepository extends JpaRepository<Assignment, Long> {
    List<Assignment> findByGroupId(Long groupId);

    @Query("SELECT a FROM Assignment a JOIN FETCH a.group JOIN FETCH a.teacher WHERE a.teacher.id = :teacherId")
    List<Assignment> findByTeacherId(Long teacherId);
}