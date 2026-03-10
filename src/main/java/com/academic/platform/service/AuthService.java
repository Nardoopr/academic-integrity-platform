package com.academic.platform.service;

import com.academic.platform.model.*;
import com.academic.platform.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final GroupRepository groupRepository;
    private final PasswordEncoder passwordEncoder;

    @Transactional
    public void registerStudent(String fullName, String email,
                                String password, Long groupId) {
        System.out.println("=== РЕГИСТРАЦИЯ НАЧАТА ===");
        System.out.println("Email: " + email);
        System.out.println("GroupId: " + groupId);

        if (userRepository.existsByEmail(email)) {
            throw new RuntimeException("Email уже используется");
        }

        Group group = groupRepository.findById(groupId)
                .orElseThrow(() -> new RuntimeException("Группа не найдена, id=" + groupId));

        System.out.println("Группа найдена: " + group.getName());

        User user = User.builder()
                .fullName(fullName)
                .email(email)
                .password(passwordEncoder.encode(password))
                .role(Role.STUDENT)
                .group(group)
                .build();

        User saved = userRepository.save(user);
        System.out.println("=== ПОЛЬЗОВАТЕЛЬ СОХРАНЁН, id=" + saved.getId() + " ===");
    }

    @Transactional
    public void registerTeacher(String fullName, String email, String password) {
        if (userRepository.existsByEmail(email)) {
            throw new RuntimeException("Email уже используется");
        }

        User user = User.builder()
                .fullName(fullName)
                .email(email)
                .password(passwordEncoder.encode(password))
                .role(Role.TEACHER)
                .build();

        userRepository.save(user);
    }
}