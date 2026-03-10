package com.academic.platform.controller;

import com.academic.platform.model.*;
import com.academic.platform.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/admin")
@RequiredArgsConstructor
public class AdminController {

    private final UserRepository userRepository;
    private final GroupRepository groupRepository;
    private final PasswordEncoder passwordEncoder;

    @GetMapping("/dashboard")
    public String dashboard(Model model) {
        model.addAttribute("users", userRepository.findAll());
        model.addAttribute("groups", groupRepository.findAll());
        model.addAttribute("studentCount",
                userRepository.findByRole(Role.STUDENT).size());
        model.addAttribute("teacherCount",
                userRepository.findByRole(Role.TEACHER).size());
        return "admin/dashboard";
    }

    // Создать группу
    @PostMapping("/group/create")
    public String createGroup(@RequestParam String name,
                              RedirectAttributes redirectAttributes) {
        if (groupRepository.existsByName(name)) {
            redirectAttributes.addFlashAttribute("error", "Группа уже существует");
        } else {
            groupRepository.save(Group.builder().name(name).build());
            redirectAttributes.addFlashAttribute("success", "Группа создана: " + name);
        }
        return "redirect:/admin/dashboard";
    }

    // Создать учителя
    @PostMapping("/teacher/create")
    public String createTeacher(
            @RequestParam String fullName,
            @RequestParam String email,
            @RequestParam String password,
            RedirectAttributes redirectAttributes) {
        if (userRepository.existsByEmail(email)) {
            redirectAttributes.addFlashAttribute("error", "Email уже используется");
        } else {
            User teacher = User.builder()
                    .fullName(fullName)
                    .email(email)
                    .password(passwordEncoder.encode(password))
                    .role(Role.TEACHER)
                    .build();
            userRepository.save(teacher);
            redirectAttributes.addFlashAttribute("success", "Преподаватель создан!");
        }
        return "redirect:/admin/dashboard";
    }
}