package com.academic.platform.controller;

import com.academic.platform.model.*;
import com.academic.platform.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;
import java.time.LocalDateTime;

@Controller
@RequestMapping("/teacher")
@RequiredArgsConstructor
public class TeacherController {

    private final UserRepository userRepository;
    private final AssignmentRepository assignmentRepository;
    private final GroupRepository groupRepository;
    private final SubmissionRepository submissionRepository;

    private User getCurrentUser(UserDetails userDetails) {
        return userRepository.findByEmail(userDetails.getUsername())
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));
    }

    @GetMapping("/dashboard")
    public String dashboard(@AuthenticationPrincipal UserDetails userDetails, Model model) {
        User teacher = getCurrentUser(userDetails);
        model.addAttribute("teacher", teacher);
        model.addAttribute("assignments",
                assignmentRepository.findByTeacherId(teacher.getId()));
        model.addAttribute("groups", groupRepository.findAll());
        return "teacher/dashboard";
    }

    @GetMapping("/profile")
    public String profile(@AuthenticationPrincipal UserDetails userDetails, Model model) {
        User teacher = getCurrentUser(userDetails);
        model.addAttribute("teacher", teacher);
        model.addAttribute("assignments",
                assignmentRepository.findByTeacherId(teacher.getId()));
        return "teacher/profile";
    }

    // Создать задание
    @PostMapping("/assignment/create")
    public String createAssignment(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam String title,
            @RequestParam String description,
            @RequestParam String subject,
            @RequestParam AssignmentType type,
            @RequestParam Long groupId,
            RedirectAttributes redirectAttributes) {
        try {
            User teacher = getCurrentUser(userDetails);
            Group group = groupRepository.findById(groupId)
                    .orElseThrow(() -> new RuntimeException("Группа не найдена"));

            Assignment assignment = Assignment.builder()
                    .title(title)
                    .description(description)
                    .subject(subject)
                    .type(type)
                    .teacher(teacher)
                    .group(group)
                    .deadline(LocalDateTime.now().plusDays(7))
                    .build();

            assignmentRepository.save(assignment);
            redirectAttributes.addFlashAttribute("success", "Задание создано!");
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", e.getMessage());
        }
        return "redirect:/teacher/dashboard";
    }

    // Просмотр работ по заданию
    @GetMapping("/assignment/{id}/submissions")
    public String viewSubmissions(@PathVariable Long id, Model model,
                                  @AuthenticationPrincipal UserDetails userDetails) {
        Assignment assignment = assignmentRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Задание не найдено"));
        model.addAttribute("assignment", assignment);
        model.addAttribute("submissions",
                submissionRepository.findByAssignmentId(id));
        return "teacher/submissions";
    }
}