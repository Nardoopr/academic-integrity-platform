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
        validateRegistration(fullName, email, password);

        Group group = groupRepository.findById(groupId)
                .orElseThrow(() -> new RuntimeException("Группа не найдена"));

        User user = User.builder()
                .fullName(fullName)
                .email(email)
                .password(passwordEncoder.encode(password))
                .role(Role.STUDENT)
                .group(group)
                .build();

        userRepository.save(user);
    }

    @Transactional
    public void registerTeacher(String fullName, String email, String password) {
        validateRegistration(fullName, email, password);

        User user = User.builder()
                .fullName(fullName)
                .email(email)
                .password(passwordEncoder.encode(password))
                .role(Role.TEACHER)
                .build();

        userRepository.save(user);
    }

    private void validateRegistration(String fullName, String email, String password) {
        if (fullName == null || fullName.isBlank() || fullName.length() > 200) {
            throw new RuntimeException("ФИО должно быть от 1 до 200 символов");
        }
        if (email == null || !email.matches("^[\\w.-]+@[\\w.-]+\\.[a-zA-Z]{2,}$")) {
            throw new RuntimeException("Некорректный формат email");
        }
        if (password == null || password.length() < 6 || password.length() > 100) {
            throw new RuntimeException("Пароль должен быть от 6 до 100 символов");
        }
        if (userRepository.existsByEmail(email)) {
            throw new RuntimeException("Этот email уже зарегистрирован");
        }
    }
}
