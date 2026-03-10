package com.academic.platform.config;

import com.academic.platform.model.*;
import com.academic.platform.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final UserRepository userRepository;
    private final GroupRepository groupRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(String... args) {

        // Создаём группу если не существует
        if (!groupRepository.existsByName("ВТиПО-47")) {
            groupRepository.save(Group.builder()
                    .name("ВТиПО-47")
                    .build());
            System.out.println("✅ Группа ВТиПО-47 создана");
        }

        // Создаём админа если не существует
        if (!userRepository.existsByEmail("admin@platform.com")) {
            userRepository.save(User.builder()
                    .fullName("Администратор")
                    .email("admin@platform.com")
                    .password(passwordEncoder.encode("admin123"))
                    .role(Role.ADMIN)
                    .build());
            System.out.println("✅ Админ создан: admin@platform.com / admin123");
        }

        // Создаём учителя если не существует
        if (!userRepository.existsByEmail("teacher@test.com")) {
            userRepository.save(User.builder()
                    .fullName("Иванов Иван Иванович")
                    .email("teacher@test.com")
                    .password(passwordEncoder.encode("teacher123"))
                    .role(Role.TEACHER)
                    .build());
            System.out.println("✅ Учитель создан: teacher@test.com / teacher123");
        }
    }
}