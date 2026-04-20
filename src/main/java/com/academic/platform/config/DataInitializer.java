package com.academic.platform.config;

import com.academic.platform.model.*;
import com.academic.platform.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Slf4j
@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final GroupRepository groupRepository;
    private final SubjectRepository subjectRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        // 1) Дисциплины 1..10
        List<Subject> allSubjects = new ArrayList<>();
        for (int i = 1; i <= 10; i++) {
            String name = "Дисциплина " + i;
            Subject s = subjectRepository.findByName(name)
                    .orElseGet(() -> subjectRepository.save(Subject.builder().name(name).build()));
            allSubjects.add(s);
        }

        // 2) Группы с закреплёнными дисциплинами
        Group g47 = ensureGroup("ВТиПО-47", allSubjects.subList(0, 5));   // 1..5
        Group g45 = ensureGroup("ВТиПО-45", allSubjects.subList(5, 10));  // 6..10

        // 3) Базовые пользователи
        createIfAbsent("admin@platform.com", "Администратор", "admin123", Role.ADMIN, null);

        User teacher = createIfAbsent("teacher@test.com", "Иванов Иван Иванович", "teacher123", Role.TEACHER, null);
        // Дадим учителю пару дисциплин (1 и 6) — чтобы он мог вести занятия в обеих группах
        if (teacher != null && teacher.getTeachingSubjects().isEmpty()) {
            teacher.getTeachingSubjects().add(allSubjects.get(0));
            teacher.getTeachingSubjects().add(allSubjects.get(5));
            userRepository.save(teacher);
            log.info("Assigned default subjects to teacher: Дисциплина 1, Дисциплина 6");
        }

        createIfAbsent("student@test.com", "Петров Пётр Петрович", "student123", Role.STUDENT, g47);
    }

    private Group ensureGroup(String name, List<Subject> subjects) {
        Group group = groupRepository.findByName(name)
                .orElseGet(() -> {
                    log.info("Creating group: {}", name);
                    return groupRepository.save(Group.builder().name(name).build());
                });
        if (group.getSubjects() == null || group.getSubjects().isEmpty()) {
            group.setSubjects(new HashSet<>(subjects));
            group = groupRepository.save(group);
            log.info("Attached {} subjects to group {}", subjects.size(), name);
        }
        return group;
    }

    private User createIfAbsent(String email, String fullName, String rawPassword, Role role, Group group) {
        Optional<User> existing = userRepository.findByEmail(email);
        if (existing.isPresent()) {
            return existing.get();
        }
        User user = userRepository.save(User.builder()
                .fullName(fullName)
                .email(email)
                .password(passwordEncoder.encode(rawPassword))
                .role(role)
                .group(group)
                .build());
        log.info("Created user: {} ({})", email, role);
        return user;
    }
}
