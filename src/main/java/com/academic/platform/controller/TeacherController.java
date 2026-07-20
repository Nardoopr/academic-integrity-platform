package com.academic.platform.controller;

import com.academic.platform.model.*;
import com.academic.platform.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import com.academic.platform.model.Role;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Controller
@RequestMapping("/teacher")
@RequiredArgsConstructor
public class TeacherController {

    private final UserRepository userRepository;
    private final AssignmentRepository assignmentRepository;
    private final GroupRepository groupRepository;
    private final SubmissionRepository submissionRepository;
    private final SubjectRepository subjectRepository;
    private final com.academic.platform.config.DetectionPolicy detectionPolicy;

    /** Калиброванный порог «уверенно ИИ» для типа задания (UI и статистика едины с FeedbackMessages). */
    private int highThreshold(AssignmentType type) {
        return detectionPolicy.decisionPercent(type == AssignmentType.CODE ? "code" : "essay");
    }

    private User getCurrentUser(UserDetails userDetails) {
        return userRepository.findByEmail(userDetails.getUsername())
                .orElseThrow(() -> new RuntimeException("Пользователь не найден"));
    }

    @GetMapping("/dashboard")
    public String dashboard(@AuthenticationPrincipal UserDetails userDetails,
                            @RequestParam(required = false) Long groupId,
                            @RequestParam(required = false) AssignmentType type,
                            @RequestParam(required = false)
                            @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate fromDate,
                            @RequestParam(required = false)
                            @org.springframework.format.annotation.DateTimeFormat(iso = org.springframework.format.annotation.DateTimeFormat.ISO.DATE) java.time.LocalDate toDate,
                            Model model) {
        User teacher = getCurrentUser(userDetails);
        model.addAttribute("teacher", teacher);

        List<Assignment> all = assignmentRepository.findByTeacherId(teacher.getId());

        List<Assignment> filtered = all.stream()
                .filter(a -> groupId == null || (a.getGroup() != null && groupId.equals(a.getGroup().getId())))
                .filter(a -> type == null || a.getType() == type)
                .filter(a -> fromDate == null || a.getDeadline() == null
                        || !a.getDeadline().toLocalDate().isBefore(fromDate))
                .filter(a -> toDate == null || a.getDeadline() == null
                        || !a.getDeadline().toLocalDate().isAfter(toDate))
                .sorted(Comparator
                        .comparing((Assignment a) -> a.getDeadline() == null ? LocalDateTime.MAX : a.getDeadline())
                        .reversed())
                .collect(Collectors.toList());

        Map<Long, Map<String, Object>> statsByAssignment = new HashMap<>();
        LocalDateTime now = LocalDateTime.now();
        for (Assignment a : filtered) {
            Map<String, Object> stats = new HashMap<>();
            int total = 0;
            if (a.getGroup() != null) {
                total = userRepository.findByGroupId(a.getGroup().getId()).stream()
                        .filter(u -> u.getRole() == Role.STUDENT)
                        .collect(Collectors.toList()).size();
            }
            List<Submission> subs = submissionRepository.findByAssignmentId(a.getId());
            int submitted = subs.size();

            List<Integer> ais = subs.stream()
                    .map(Submission::getAiWrittenPercent)
                    .filter(Objects::nonNull)
                    .collect(Collectors.toList());
            double aiAvg = ais.isEmpty() ? 0.0 : ais.stream().mapToInt(Integer::intValue).average().orElse(0);
            int highThr = highThreshold(a.getType());
            long highAi = ais.stream().filter(p -> p >= highThr).count();
            long lowAi = ais.stream().filter(p -> p < 40).count();

            stats.put("total", total);
            stats.put("submitted", submitted);
            stats.put("allDone", total > 0 && submitted >= total);
            stats.put("aiAvg", Math.round(aiAvg));
            stats.put("highAi", highAi);
            stats.put("lowAi", lowAi);
            stats.put("highThr", highThr);
            stats.put("expired", a.getDeadline() != null && now.isAfter(a.getDeadline()));
            statsByAssignment.put(a.getId(), stats);
        }

        // subjects available per group for this teacher: intersection(group.subjects, teacher.teachingSubjects)
        Map<Long, List<Map<String, Object>>> subjectsByGroup = new HashMap<>();
        Set<Subject> mySubjects = teacher.getTeachingSubjects() != null
                ? new HashSet<>(teacher.getTeachingSubjects())
                : new HashSet<>();
        List<Group> allGroups = groupRepository.findAll();
        for (Group g : allGroups) {
            List<Map<String, Object>> list = new ArrayList<>();
            if (g.getSubjects() != null) {
                for (Subject s : g.getSubjects()) {
                    if (mySubjects.contains(s)) {
                        Map<String, Object> sub = new HashMap<>();
                        sub.put("id", s.getId());
                        sub.put("name", s.getName());
                        list.add(sub);
                    }
                }
            }
            list.sort(Comparator.comparing(m -> String.valueOf(m.get("name"))));
            subjectsByGroup.put(g.getId(), list);
        }

        model.addAttribute("assignments", filtered);
        model.addAttribute("statsByAssignment", statsByAssignment);
        model.addAttribute("groups", allGroups);
        model.addAttribute("filterGroupId", groupId);
        model.addAttribute("filterType", type != null ? type.name() : null);
        model.addAttribute("filterFromDate", fromDate);
        model.addAttribute("filterToDate", toDate);
        model.addAttribute("teacherSubjects", mySubjects);
        model.addAttribute("subjectsByGroupJson", toJson(subjectsByGroup));
        return "teacher/dashboard";
    }

    private String toJson(Map<Long, List<Map<String, Object>>> map) {
        StringBuilder sb = new StringBuilder("{");
        boolean first = true;
        for (Map.Entry<Long, List<Map<String, Object>>> e : map.entrySet()) {
            if (!first) sb.append(",");
            first = false;
            sb.append("\"").append(e.getKey()).append("\":[");
            boolean f2 = true;
            for (Map<String, Object> s : e.getValue()) {
                if (!f2) sb.append(",");
                f2 = false;
                sb.append("{\"id\":").append(s.get("id"))
                  .append(",\"name\":\"")
                  .append(String.valueOf(s.get("name")).replace("\\", "\\\\").replace("\"", "\\\""))
                  .append("\"}");
            }
            sb.append("]");
        }
        sb.append("}");
        return sb.toString();
    }

    @GetMapping("/profile")
    public String profile(@AuthenticationPrincipal UserDetails userDetails, Model model) {
        User teacher = getCurrentUser(userDetails);
        List<Assignment> assignments = assignmentRepository.findByTeacherId(teacher.getId());
        List<Submission> allSubs = assignments.stream()
                .flatMap(a -> submissionRepository.findByAssignmentId(a.getId()).stream())
                .toList();
        long graded = allSubs.stream().filter(s -> s.getFinalScore() != null).count();
        long pending = allSubs.size() - graded;
        long highAi = allSubs.stream()
                .filter(s -> s.getAiWrittenPercent() != null && s.getAssignment() != null
                        && s.getAiWrittenPercent() >= highThreshold(s.getAssignment().getType()))
                .count();

        Set<Long> groupIds = assignments.stream()
                .filter(a -> a.getGroup() != null)
                .map(a -> a.getGroup().getId())
                .collect(Collectors.toSet());

        model.addAttribute("teacher", teacher);
        model.addAttribute("assignmentsCount", assignments.size());
        model.addAttribute("submissionsCount", allSubs.size());
        model.addAttribute("gradedCount", graded);
        model.addAttribute("pendingCount", pending);
        model.addAttribute("highAiCount", highAi);
        model.addAttribute("groupsCount", groupIds.size());
        return "teacher/profile";
    }

    @PostMapping("/assignment/create")
    public String createAssignment(
            @AuthenticationPrincipal UserDetails userDetails,
            @RequestParam String title,
            @RequestParam String description,
            @RequestParam Long subjectId,
            @RequestParam AssignmentType type,
            @RequestParam Long groupId,
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime deadline,
            RedirectAttributes redirectAttributes) {
        try {
            User teacher = getCurrentUser(userDetails);
            Group group = groupRepository.findById(groupId)
                    .orElseThrow(() -> new RuntimeException("Группа не найдена"));
            Subject subject = subjectRepository.findById(subjectId)
                    .orElseThrow(() -> new RuntimeException("Дисциплина не найдена"));

            // Проверка: учитель действительно ведёт эту дисциплину
            if (teacher.getTeachingSubjects() == null || !teacher.getTeachingSubjects().contains(subject)) {
                redirectAttributes.addFlashAttribute("error", "Вы не ведёте эту дисциплину");
                return "redirect:/teacher/dashboard";
            }
            // Проверка: дисциплина читается в этой группе
            if (group.getSubjects() == null || !group.getSubjects().contains(subject)) {
                redirectAttributes.addFlashAttribute("error",
                        "Дисциплина \"" + subject.getName() + "\" не преподаётся в группе " + group.getName());
                return "redirect:/teacher/dashboard";
            }

            if (title.isBlank() || title.length() > 200) {
                redirectAttributes.addFlashAttribute("error", "Название задания: 1-200 символов");
                return "redirect:/teacher/dashboard";
            }

            Assignment assignment = Assignment.builder()
                    .title(title)
                    .description(description)
                    .subject(subject)
                    .type(type)
                    .teacher(teacher)
                    .group(group)
                    .deadline(deadline != null ? deadline : LocalDateTime.now().plusDays(7))
                    .build();

            assignmentRepository.save(assignment);
            redirectAttributes.addFlashAttribute("success", "Задание создано!");
        } catch (Exception e) {
            log.error("Ошибка создания задания: {}", e.getMessage());
            redirectAttributes.addFlashAttribute("error", e.getMessage());
        }
        return "redirect:/teacher/dashboard";
    }

    @GetMapping("/assignment/{id}/submissions")
    public String viewSubmissions(@PathVariable Long id, Model model,
                                  @RequestParam(required = false, defaultValue = "date") String sort,
                                  @RequestParam(required = false) String filter,
                                  @AuthenticationPrincipal UserDetails userDetails,
                                  RedirectAttributes redirectAttributes) {
        User teacher = getCurrentUser(userDetails);
        Assignment assignment = assignmentRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Задание не найдено"));

        if (!assignment.getTeacher().getId().equals(teacher.getId())) {
            redirectAttributes.addFlashAttribute("error", "Это задание другого преподавателя");
            return "redirect:/teacher/dashboard";
        }

        List<Submission> subs = submissionRepository.findByAssignmentId(id);

        int totalStudents = 0;
        if (assignment.getGroup() != null) {
            totalStudents = (int) userRepository.findByGroupId(assignment.getGroup().getId()).stream()
                    .filter(u -> u.getRole() == Role.STUDENT).count();
        }

        List<Integer> ais = subs.stream()
                .map(Submission::getAiWrittenPercent)
                .filter(Objects::nonNull)
                .collect(Collectors.toList());
        double aiAvg = ais.isEmpty() ? 0 : ais.stream().mapToInt(Integer::intValue).average().orElse(0);
        int highThr = highThreshold(assignment.getType());
        long highAi = ais.stream().filter(p -> p >= highThr).count();
        long lowAi = ais.stream().filter(p -> p < 40).count();
        long midAi = ais.size() - highAi - lowAi;
        long graded = subs.stream().filter(s -> s.getFinalScore() != null).count();
        long labeled = subs.stream().filter(s -> s.getTeacherVerdict() != null).count();

        if ("high".equals(filter)) {
            subs = subs.stream().filter(s -> s.getAiWrittenPercent() != null && s.getAiWrittenPercent() >= highThr).collect(Collectors.toList());
        } else if ("low".equals(filter)) {
            subs = subs.stream().filter(s -> s.getAiWrittenPercent() != null && s.getAiWrittenPercent() < 40).collect(Collectors.toList());
        } else if ("ungraded".equals(filter)) {
            subs = subs.stream().filter(s -> s.getFinalScore() == null).collect(Collectors.toList());
        }

        Comparator<Submission> cmp;
        switch (sort) {
            case "ai_desc":
                cmp = Comparator.comparing((Submission s) -> s.getAiWrittenPercent() == null ? -1 : s.getAiWrittenPercent()).reversed();
                break;
            case "ai_asc":
                cmp = Comparator.comparing(s -> s.getAiWrittenPercent() == null ? Integer.MAX_VALUE : s.getAiWrittenPercent());
                break;
            case "name":
                cmp = Comparator.comparing(s -> s.getStudent() != null && s.getStudent().getFullName() != null ? s.getStudent().getFullName() : "");
                break;
            case "date":
            default:
                cmp = Comparator.comparing((Submission s) -> s.getSubmittedAt() == null ? LocalDateTime.MIN : s.getSubmittedAt()).reversed();
        }
        subs = subs.stream().sorted(cmp).collect(Collectors.toList());

        model.addAttribute("assignment", assignment);
        model.addAttribute("submissions", subs);
        model.addAttribute("totalStudents", totalStudents);
        model.addAttribute("submittedCount", submissionRepository.findByAssignmentId(id).size());
        model.addAttribute("aiAvg", Math.round(aiAvg));
        model.addAttribute("highAi", highAi);
        model.addAttribute("midAi", midAi);
        model.addAttribute("lowAi", lowAi);
        model.addAttribute("highThreshold", highThr);
        model.addAttribute("graded", graded);
        model.addAttribute("labeledCount", labeled);
        model.addAttribute("sort", sort);
        model.addAttribute("filter", filter);
        return "teacher/submissions";
    }

    @PostMapping("/assignment/{id}/update")
    @org.springframework.transaction.annotation.Transactional
    public String updateAssignment(@PathVariable Long id,
                                   @AuthenticationPrincipal UserDetails userDetails,
                                   @RequestParam String title,
                                   @RequestParam(required = false) String description,
                                   @RequestParam(required = false)
                                   @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime deadline,
                                   RedirectAttributes redirectAttributes) {
        try {
            User teacher = getCurrentUser(userDetails);
            Assignment a = assignmentRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Задание не найдено"));
            if (!a.getTeacher().getId().equals(teacher.getId())) {
                redirectAttributes.addFlashAttribute("error", "Это задание другого преподавателя");
                return "redirect:/teacher/dashboard";
            }
            if (title == null || title.isBlank() || title.length() > 200) {
                redirectAttributes.addFlashAttribute("error", "Название задания: 1-200 символов");
                return "redirect:/teacher/dashboard";
            }
            a.setTitle(title.trim());
            a.setDescription(description);
            a.setDeadline(deadline);
            assignmentRepository.save(a);
            redirectAttributes.addFlashAttribute("success", "Задание обновлено: " + a.getTitle());
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", "Ошибка: " + e.getMessage());
        }
        return "redirect:/teacher/dashboard";
    }

    @PostMapping("/assignment/{id}/delete")
    @org.springframework.transaction.annotation.Transactional
    public String deleteAssignment(@PathVariable Long id,
                                   @AuthenticationPrincipal UserDetails userDetails,
                                   RedirectAttributes redirectAttributes) {
        try {
            User teacher = getCurrentUser(userDetails);
            Assignment a = assignmentRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Задание не найдено"));
            if (!a.getTeacher().getId().equals(teacher.getId())) {
                redirectAttributes.addFlashAttribute("error", "Это задание другого преподавателя");
                return "redirect:/teacher/dashboard";
            }
            List<Submission> subs = submissionRepository.findByAssignmentId(id);
            submissionRepository.deleteAll(subs);
            assignmentRepository.delete(a);
            redirectAttributes.addFlashAttribute("success", "Задание удалено: " + a.getTitle());
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", "Не удалось удалить: " + e.getMessage());
        }
        return "redirect:/teacher/dashboard";
    }

    @PostMapping("/submission/{id}/grade")
    public String gradeSubmission(
            @PathVariable Long id,
            @RequestParam Integer finalScore,
            @RequestParam(required = false) String teacherComment,
            @AuthenticationPrincipal UserDetails userDetails,
            RedirectAttributes redirectAttributes) {
        try {
            User teacher = getCurrentUser(userDetails);
            Submission submission = submissionRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Работа не найдена"));

            // Проверка владения
            if (!submission.getAssignment().getTeacher().getId().equals(teacher.getId())) {
                redirectAttributes.addFlashAttribute("error", "Вы не можете оценить эту работу");
                return "redirect:/teacher/dashboard";
            }

            if (finalScore < 0 || finalScore > 100) {
                redirectAttributes.addFlashAttribute("error", "Оценка должна быть от 0 до 100");
                return "redirect:/teacher/assignment/" +
                        submission.getAssignment().getId() + "/submissions";
            }

            submission.setFinalScore(finalScore);
            submission.setTeacherComment(teacherComment);
            submissionRepository.save(submission);

            redirectAttributes.addFlashAttribute("success", "Оценка выставлена!");
            return "redirect:/teacher/assignment/" +
                    submission.getAssignment().getId() + "/submissions";
        } catch (Exception e) {
            log.error("Ошибка оценивания: {}", e.getMessage());
            redirectAttributes.addFlashAttribute("error", e.getMessage());
            return "redirect:/teacher/dashboard";
        }
    }

    /**
     * Вердикт преподавателя — истинная метка для дообучения моделей (data flywheel).
     * Не зависит от оценки: преподаватель может подтвердить или опровергнуть
     * предсказание ИИ-детектора в любой момент.
     */
    @PostMapping("/submission/{id}/verdict")
    @org.springframework.transaction.annotation.Transactional
    public String recordVerdict(
            @PathVariable Long id,
            @RequestParam TeacherVerdict verdict,
            @AuthenticationPrincipal UserDetails userDetails,
            RedirectAttributes redirectAttributes) {
        try {
            User teacher = getCurrentUser(userDetails);
            Submission submission = submissionRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Работа не найдена"));

            if (!submission.getAssignment().getTeacher().getId().equals(teacher.getId())) {
                redirectAttributes.addFlashAttribute("error", "Вы не можете оценить эту работу");
                return "redirect:/teacher/dashboard";
            }

            submission.setTeacherVerdict(verdict);
            submission.setVerdictAt(LocalDateTime.now());
            submissionRepository.save(submission);

            redirectAttributes.addFlashAttribute("success", "Вердикт сохранён — он улучшит модель.");
            return "redirect:/teacher/assignment/" +
                    submission.getAssignment().getId() + "/submissions";
        } catch (Exception e) {
            log.error("Ошибка сохранения вердикта: {}", e.getMessage());
            redirectAttributes.addFlashAttribute("error", e.getMessage());
            return "redirect:/teacher/dashboard";
        }
    }
}
