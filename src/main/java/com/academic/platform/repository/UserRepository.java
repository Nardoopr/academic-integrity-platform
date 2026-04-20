package com.academic.platform.repository;

import com.academic.platform.model.User;
import com.academic.platform.model.Role;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    List<User> findByRole(Role role);
    List<User> findByGroupId(Long groupId);
    boolean existsByEmail(String email);
}