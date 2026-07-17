package com.academic.platform.controller;

import com.academic.platform.dto.DocumentExtraction;
import com.academic.platform.dto.SubmissionProvenance;
import com.academic.platform.model.Assignment;
import com.academic.platform.model.Submission;
import com.academic.platform.model.User;
import com.academic.platform.repository.*;
import com.academic.platform.service.DocumentTextExtractor;
import com.academic.platform.service.SubmissionService;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import org.springframework.format.annotation.DateTimeFormat;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Controller
@RequestMapping("/student")
@RequiredArgsConstructor
public class StudentController {
    private final SubmissionService submissionService;
    private final UserRepository userRepository;
    private final AssignmentRepository assignmentRepository;
    private final SubmissionRepository submissionRepository;
    private final DocumentTextExtractor documentTextExtractor;

    private User getCurrentUser(UserDetails userDetails) {
        return userRepository.findByEmail(userDetails.getUsername())
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));
    }

    @GetMapping("/dashboard")
    public String dashboard(@AuthenticationPrincipal UserDetails userDetails,
                            @RequestParam(required = false)
                            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                            @RequestParam(required = false)
                            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                            Model model) {
        User student = getCurrentUser(userDetails);
        model.addAttribute("student", student);

        List<Submission> submissions = submissionRepository.findByStudentId(student.getId());
        Map<Long, Submission> submissionByAssignment = submissions.stream()
                .filter(s -> s.getAssignment() != null)
                .collect(Collectors.toMap(
                        s -> s.getAssignment().getId(),
                        s -> s,
                        (a, b) -> a));

        if (student.getGroup() != null) {
            LocalDateTime now = LocalDateTime.now();
            List<Assignment> all = assignmentRepository.findByGroupId(student.getGroup().getId());

            List<Assignment> visible = all.stream()
                    .filter(a -> {
                        boolean submitted = submissionByAssignment.containsKey(a.getId());
                        boolean expired = a.getDeadline() != null && now.isAfter(a.getDeadline());
                        return submitted || !expired;
                    })
                    .filter(a -> fromDate == null || a.getDeadline() == null
                            || !a.getDeadline().toLocalDate().isBefore(fromDate))
                    .filter(a -> toDate == null || a.getDeadline() == null
                            || !a.getDeadline().toLocalDate().isAfter(toDate))
                    .sorted(Comparator
                            .comparing((Assignment a) -> submissionByAssignment.containsKey(a.getId()))
                            .thenComparing(a -> a.getDeadline() == null ? LocalDateTime.MAX : a.getDeadline()))
                    .collect(Collectors.toList());

            Map<Long, String> statusByAssignment = new HashMap<>();
            for (Assignment a : visible) {
                if (submissionByAssignment.containsKey(a.getId())) {
                    statusByAssignment.put(a.getId(), "SUBMITTED");
                } else if (a.getDeadline() != null && now.isAfter(a.getDeadline())) {
                    statusByAssignment.put(a.getId(), "EXPIRED");
                } else {
                    statusByAssignment.put(a.getId(), "ACTIVE");
                }
            }

            model.addAttribute("assignments", visible);
            model.addAttribute("statusByAssignment", statusByAssignment);
            model.addAttribute("submissionByAssignment", submissionByAssignment);
        }

        model.addAttribute("submissions", submissions);
        model.addAttribute("filterFromDate", fromDate);
        model.addAttribute("filterToDate", toDate);

        return "student/dashboard";
    }

    @GetMapping("/profile")
    public String profile(@AuthenticationPrincipal UserDetails userDetails, Model model) {
        User student = getCurrentUser(userDetails);
        List<Submission> allSubs = submissionRepository.findByStudentId(student.getId());
        List<Submission> graded = allSubs.stream()
                .filter(s -> s.getFinalScore() != null)
                .toList();
        double avg = graded.isEmpty() ? 0.0 :
                graded.stream().mapToInt(Submission::getFinalScore).average().orElse(0.0);
        double avgAi = graded.stream()
                .filter(s -> s.getAiWrittenPercent() != null)
                .mapToInt(Submission::getAiWrittenPercent)
                .average().orElse(-1);
        long pending = allSubs.stream().filter(s -> s.getFinalScore() == null).count();

        long totalAvailable = student.getGroup() == null ? 0 :
                assignmentRepository.findByGroupId(student.getGroup().getId()).size();

        model.addAttribute("student", student);
        model.addAttribute("submissionsCount", allSubs.size());
        model.addAttribute("gradedCount", graded.size());
        model.addAttribute("pendingCount", pending);
        model.addAttribute("avgScore", Math.round(avg * 10.0) / 10.0);
        model.addAttribute("avgAi", avgAi < 0 ? null : (int) Math.round(avgAi));
        model.addAttribute("totalAvailable", totalAvailable);
        return "student/profile";
    }

    @GetMapping("/grades")
    public String grades(@AuthenticationPrincipal UserDetails userDetails,
                         @RequestParam(required = false) String subject,
                         @RequestParam(required = false)
                         @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
                         @RequestParam(required = false)
                         @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
                         Model model) {
        User student = getCurrentUser(userDetails);
        List<Submission> subs = submissionRepository.findByStudentId(student.getId()).stream()
                .filter(s -> s.getFinalScore() != null)
                .filter(s -> subject == null || subject.isEmpty()
                        || (s.getAssignment() != null && s.getAssignment().getSubject() != null
                            && subject.equals(s.getAssignment().getSubject().getName())))
                .filter(s -> fromDate == null || s.getSubmittedAt() == null
                        || !s.getSubmittedAt().toLocalDate().isBefore(fromDate))
                .filter(s -> toDate == null || s.getSubmittedAt() == null
                        || !s.getSubmittedAt().toLocalDate().isAfter(toDate))
                .sorted(Comparator.comparing(
                        (Submission s) -> s.getSubmittedAt() == null ? LocalDateTime.MIN : s.getSubmittedAt()).reversed())
                .collect(Collectors.toList());

        List<String> subjectsList = submissionRepository.findByStudentId(student.getId()).stream()
                .filter(s -> s.getFinalScore() != null && s.getAssignment() != null && s.getAssignment().getSubject() != null)
                .map(s -> s.getAssignment().getSubject().getName())
                .distinct()
                .sorted()
                .collect(Collectors.toList());

        double avg = subs.stream().filter(s -> s.getFinalScore() != null)
                .mapToInt(Submission::getFinalScore).average().orElse(0);

        model.addAttribute("student", student);
        model.addAttribute("submissions", subs);
        model.addAttribute("subjectsList", subjectsList);
        model.addAttribute("filterSubject", subject);
        model.addAttribute("filterFromDate", fromDate);
        model.addAttribute("filterToDate", toDate);
        model.addAttribute("avgScore", Math.round(avg));
        return "student/grades";
    }

    @GetMapping("/submit/{assignmentId}")
    public String submitPage(@PathVariable Long assignmentId,
                             @AuthenticationPrincipal UserDetails userDetails,
                             Model model,
                             RedirectAttributes redirectAttributes) {
        Assignment assignment = assignmentRepository.findById(assignmentId)
                .orElseThrow(() -> new RuntimeException("Задание не найдено"));

        User student = getCurrentUser(userDetails);

        // Проверка принадлежности к группе
        if (student.getGroup() == null ||
                !student.getGroup().getId().equals(assignment.getGroup().getId())) {
            redirectAttributes.addFlashAttribute("error", "Это задание не для вашей группы");
            return "redirect:/student/dashboard";
        }

        // Проверка дедлайна
        if (assignment.getDeadline() != null && LocalDateTime.now().isAfter(assignment.getDeadline())) {
            redirectAttributes.addFlashAttribute("error", "Дедлайн для этого задания истёк");
            return "redirect:/student/dashboard";
        }

        boolean alreadySubmitted = submissionRepository
                .findByStudentIdAndAssignmentId(student.getId(), assignmentId)
                .isPresent();

        model.addAttribute("assignment", assignment);
        model.addAttribute("alreadySubmitted", alreadySubmitted);
        return "student/submit";
    }

    // Защита от мусорных/враждебных значений телеметрии (приходит с клиента).
    private static Integer clampInt(Integer v) {
        if (v == null) return null;
        return Math.max(0, Math.min(v, 10_000_000));
    }

    private static Long clampLong(Long v) {
        if (v == null) return null;
        return Math.max(0L, Math.min(v, 86_400_000L)); // не больше суток
    }

    @PostMapping("/submit/{assignmentId}")
    public String submitWork(@PathVariable Long assignmentId,
                             @RequestParam(required = false) String content,
                             @RequestParam(required = false) MultipartFile file,
                             @RequestParam(required = false) Integer pasteEventCount,
                             @RequestParam(required = false) Integer pastedChars,
                             @RequestParam(required = false) Integer largestPasteChars,
                             @RequestParam(required = false) Integer typedChars,
                             @RequestParam(required = false) Integer correctionCount,
                             @RequestParam(required = false) Long activeMs,
                             @AuthenticationPrincipal UserDetails userDetails,
                             RedirectAttributes redirectAttributes) {
        try {
            User student = getCurrentUser(userDetails);
            Assignment assignment = assignmentRepository.findById(assignmentId)
                    .orElseThrow(() -> new RuntimeException("Задание не найдено"));

            // Проверка группы
            if (student.getGroup() == null ||
                    !student.getGroup().getId().equals(assignment.getGroup().getId())) {
                redirectAttributes.addFlashAttribute("error", "Это задание не для вашей группы");
                return "redirect:/student/dashboard";
            }

            // Проверка дедлайна
            if (assignment.getDeadline() != null && LocalDateTime.now().isAfter(assignment.getDeadline())) {
                redirectAttributes.addFlashAttribute("error", "Дедлайн для этого задания истёк");
                return "redirect:/student/dashboard";
            }

            // Источник контента: загруженный файл имеет приоритет над текстом из поля
            String finalContent = content;
            DocumentExtraction document = null;
            if (file != null && !file.isEmpty()) {
                try {
                    document = documentTextExtractor.extract(file);
                    finalContent = document.text();
                } catch (IOException ex) {
                    redirectAttributes.addFlashAttribute("error",
                            "Не удалось прочитать файл. Поддерживаются PDF, DOCX, ODT, TXT, RTF.");
                    return "redirect:/student/submit/" + assignmentId;
                }
            }

            // Проверка размера контента
            if (finalContent == null || finalContent.isBlank() || finalContent.length() < 50) {
                redirectAttributes.addFlashAttribute("error",
                        "Введите текст или загрузите файл — минимум 50 символов содержимого");
                return "redirect:/student/submit/" + assignmentId;
            }
            if (finalContent.length() > 50000) {
                redirectAttributes.addFlashAttribute("error", "Максимальный размер работы — 50 000 символов");
                return "redirect:/student/submit/" + assignmentId;
            }

            SubmissionProvenance provenance = new SubmissionProvenance(
                    clampInt(pasteEventCount), clampInt(pastedChars), clampInt(largestPasteChars),
                    clampInt(typedChars), clampInt(correctionCount), clampLong(activeMs));
            submissionService.submitWork(student.getId(), assignmentId, finalContent, provenance, document);
            redirectAttributes.addFlashAttribute("success", "Работа сдана и проверена AI!");
        } catch (Exception e) {
            log.error("Ошибка при отправке работы: {}", e.getMessage());
            redirectAttributes.addFlashAttribute("error", e.getMessage());
        }
        return "redirect:/student/dashboard";
    }
}
