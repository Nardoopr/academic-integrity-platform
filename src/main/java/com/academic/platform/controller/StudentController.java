package com.academic.platform.controller;

import com.academic.platform.model.Assignment;
import com.academic.platform.model.User;
import com.academic.platform.repository.*;
import com.academic.platform.service.SubmissionService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequestMapping("/student")
@RequiredArgsConstructor
public class StudentController {
    private final SubmissionService submissionService;
    private final UserRepository userRepository;
    private final AssignmentRepository assignmentRepository;
    private final SubmissionRepository submissionRepository;

    // Получаем текущего пользователя из БД
    private User getCurrentUser(UserDetails userDetails) {
        return userRepository.findByEmail(userDetails.getUsername())
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));
    }

    @GetMapping("/dashboard")
    public String dashboard(@AuthenticationPrincipal UserDetails userDetails, Model model) {
        User student = getCurrentUser(userDetails);
        model.addAttribute("student", student);

        // Задания для группы студента
        if (student.getGroup() != null) {
            model.addAttribute("assignments",
                    assignmentRepository.findByGroupId(student.getGroup().getId()));
        }

        // Работы студента
        model.addAttribute("submissions",
                submissionRepository.findByStudentId(student.getId()));

        return "student/dashboard";
    }

    @GetMapping("/profile")
    public String profile(@AuthenticationPrincipal UserDetails userDetails, Model model) {
        User student = getCurrentUser(userDetails);
        model.addAttribute("student", student);
        model.addAttribute("submissions",
                submissionRepository.findByStudentId(student.getId()));
        return "student/profile";
    }
    @GetMapping("/submit/{assignmentId}")
    public String submitPage(@PathVariable Long assignmentId,
                             @AuthenticationPrincipal UserDetails userDetails,
                             Model model) {
        Assignment assignment = assignmentRepository.findById(assignmentId)
                .orElseThrow(() -> new RuntimeException("Задание не найдено"));
        model.addAttribute("assignment", assignment);
        return "student/submit";
    }

    @PostMapping("/submit/{assignmentId}")
    public String submitWork(@PathVariable Long assignmentId,
                             @RequestParam String content,
                             @AuthenticationPrincipal UserDetails userDetails,
                             RedirectAttributes redirectAttributes) {
        try {
            User student = getCurrentUser(userDetails);
            submissionService.submitWork(student.getId(), assignmentId, content);
            redirectAttributes.addFlashAttribute("success",
                    "Работа сдана! AI проверяет её...");
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", e.getMessage());
        }
        return "redirect:/student/dashboard";
    }
}