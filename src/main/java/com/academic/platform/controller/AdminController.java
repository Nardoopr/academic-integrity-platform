package com.academic.platform.controller;

import com.academic.platform.model.*;
import com.academic.platform.repository.*;
import com.academic.platform.service.ModelQualityService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

import java.nio.charset.StandardCharsets;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

@Controller
@RequestMapping("/admin")
@RequiredArgsConstructor
public class AdminController {

    private final UserRepository userRepository;
    private final GroupRepository groupRepository;
    private final SubjectRepository subjectRepository;
    private final AssignmentRepository assignmentRepository;
    private final SubmissionRepository submissionRepository;
    private final PasswordEncoder passwordEncoder;
    private final ModelQualityService modelQualityService;

    @GetMapping("/dashboard")
    public String dashboard(@RequestParam(required = false) String roleFilter,
                            @RequestParam(required = false) String q,
                            Model model) {
        List<User> users = userRepository.findAll().stream()
                .filter(u -> roleFilter == null || roleFilter.isEmpty() || u.getRole().name().equalsIgnoreCase(roleFilter))
                .filter(u -> q == null || q.isEmpty()
                        || (u.getFullName() != null && u.getFullName().toLowerCase().contains(q.toLowerCase()))
                        || (u.getEmail() != null && u.getEmail().toLowerCase().contains(q.toLowerCase())))
                .sorted(Comparator.comparing((User u) -> u.getRole().name()).thenComparing(User::getFullName))
                .collect(Collectors.toList());

        model.addAttribute("users", users);
        model.addAttribute("groups", groupRepository.findAll());
        model.addAttribute("subjects", subjectRepository.findAll());
        model.addAttribute("studentCount",
                userRepository.findByRole(Role.STUDENT).size());
        model.addAttribute("teacherCount",
                userRepository.findByRole(Role.TEACHER).size());
        model.addAttribute("roleFilter", roleFilter);
        model.addAttribute("q", q);
        return "admin/dashboard";
    }

    /** Качество детектора на реальных вердиктах + датасет для переобучения. */
    @GetMapping("/model-quality")
    public String modelQuality(Model model) {
        model.addAttribute("mq", modelQualityService.compute());
        return "admin/model-quality";
    }

    /** Экспорт размеченных преподавателями работ (CSV) для переобучения модели. */
    @GetMapping(value = "/labeled-data.csv", produces = "text/csv")
    @ResponseBody
    public ResponseEntity<String> exportLabeledData() {
        List<Submission> labeled = submissionRepository.findByTeacherVerdictIsNotNull();
        StringBuilder sb = new StringBuilder();
        sb.append("id,model_version,predicted_ai_percent,teacher_verdict,verdict_at,")
          .append("paste_event_count,pasted_percent,source_format,content_length,content\n");
        for (Submission s : labeled) {
            sb.append(s.getId()).append(',')
              .append(csv(s.getModelVersion())).append(',')
              .append(s.getAiWrittenPercent() == null ? "" : s.getAiWrittenPercent()).append(',')
              .append(csv(s.getTeacherVerdict() == null ? null : s.getTeacherVerdict().name())).append(',')
              .append(csv(s.getVerdictAt() == null ? null : s.getVerdictAt().toString())).append(',')
              .append(s.getPasteEventCount() == null ? "" : s.getPasteEventCount()).append(',')
              .append(s.getPastedPercent() == null ? "" : s.getPastedPercent()).append(',')
              .append(csv(s.getSourceFormat())).append(',')
              .append(s.getContent() == null ? 0 : s.getContent().length()).append(',')
              .append(csv(s.getContent())).append('\n');
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"labeled-data.csv\"")
                .contentType(new MediaType("text", "csv", StandardCharsets.UTF_8))
                .body(sb.toString());
    }

    /** Экранирование поля для CSV (кавычки, запятые, переводы строк). */
    private static String csv(String v) {
        if (v == null) return "";
        return "\"" + v.replace("\"", "\"\"") + "\"";
    }

    @PostMapping("/teacher/{id}/subjects")
    @org.springframework.transaction.annotation.Transactional
    public String updateTeacherSubjects(@PathVariable Long id,
                                        @RequestParam(required = false) List<Long> subjectIds,
                                        RedirectAttributes redirectAttributes) {
        try {
            User teacher = userRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Преподаватель не найден"));
            if (teacher.getRole() != Role.TEACHER) {
                redirectAttributes.addFlashAttribute("error", "Дисциплины можно назначать только преподавателям");
                return "redirect:/admin/dashboard";
            }
            teacher.getTeachingSubjects().clear();
            if (subjectIds != null && !subjectIds.isEmpty()) {
                teacher.getTeachingSubjects().addAll(subjectRepository.findAllById(subjectIds));
            }
            userRepository.save(teacher);
            redirectAttributes.addFlashAttribute("success",
                    "Дисциплины обновлены у: " + teacher.getFullName());
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", "Ошибка: " + e.getMessage());
        }
        return "redirect:/admin/dashboard";
    }

    @PostMapping("/user/{id}/update")
    public String updateUser(@PathVariable Long id,
                             @RequestParam String fullName,
                             @RequestParam String email,
                             @RequestParam(required = false) Long groupId,
                             @RequestParam(required = false) String newPassword,
                             RedirectAttributes redirectAttributes) {
        try {
            User user = userRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Пользователь не найден"));

            if (fullName == null || fullName.isBlank()) {
                redirectAttributes.addFlashAttribute("error", "ФИО не может быть пустым");
                return "redirect:/admin/dashboard";
            }
            if (email == null || email.isBlank()) {
                redirectAttributes.addFlashAttribute("error", "Email не может быть пустым");
                return "redirect:/admin/dashboard";
            }

            if (!email.equals(user.getEmail()) && userRepository.existsByEmail(email)) {
                redirectAttributes.addFlashAttribute("error", "Email уже используется другим пользователем");
                return "redirect:/admin/dashboard";
            }

            user.setFullName(fullName.trim());
            user.setEmail(email.trim());

            if (user.getRole() == Role.STUDENT) {
                if (groupId != null) {
                    Group g = groupRepository.findById(groupId)
                            .orElseThrow(() -> new RuntimeException("Группа не найдена"));
                    user.setGroup(g);
                } else {
                    user.setGroup(null);
                }
            }

            if (newPassword != null && !newPassword.isBlank()) {
                if (newPassword.length() < 6) {
                    redirectAttributes.addFlashAttribute("error", "Пароль — минимум 6 символов");
                    return "redirect:/admin/dashboard";
                }
                user.setPassword(passwordEncoder.encode(newPassword));
            }

            userRepository.save(user);
            redirectAttributes.addFlashAttribute("success", "Пользователь обновлён: " + user.getFullName());
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", "Ошибка обновления: " + e.getMessage());
        }
        return "redirect:/admin/dashboard";
    }

    @PostMapping("/user/{id}/delete")
    @org.springframework.transaction.annotation.Transactional
    public String deleteUser(@PathVariable Long id, RedirectAttributes redirectAttributes) {
        try {
            User user = userRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Пользователь не найден"));
            if (user.getRole() == Role.ADMIN) {
                redirectAttributes.addFlashAttribute("error", "Нельзя удалить администратора");
                return "redirect:/admin/dashboard";
            }
            if (user.getRole() == Role.TEACHER) {
                List<Assignment> teaching = assignmentRepository.findByTeacherId(user.getId());
                for (Assignment a : teaching) {
                    List<Submission> subs = submissionRepository.findByAssignmentId(a.getId());
                    submissionRepository.deleteAll(subs);
                }
                assignmentRepository.deleteAll(teaching);
                user.getTeachingSubjects().clear();
            }
            if (user.getRole() == Role.STUDENT) {
                List<Submission> subs = submissionRepository.findByStudentId(user.getId());
                submissionRepository.deleteAll(subs);
            }
            userRepository.delete(user);
            redirectAttributes.addFlashAttribute("success", "Пользователь удалён: " + user.getFullName());
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", "Не удалось удалить: " + e.getMessage());
        }
        return "redirect:/admin/dashboard";
    }

    @PostMapping("/group/{id}/delete")
    @org.springframework.transaction.annotation.Transactional
    public String deleteGroup(@PathVariable Long id, RedirectAttributes redirectAttributes) {
        try {
            Group group = groupRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Группа не найдена"));
            List<User> students = userRepository.findByGroupId(id);
            if (!students.isEmpty()) {
                redirectAttributes.addFlashAttribute("error",
                        "В группе " + group.getName() + " ещё " + students.size() + " студент(ов). Сначала переведите их в другую группу.");
                return "redirect:/admin/dashboard";
            }
            List<Assignment> groupAssignments = assignmentRepository.findByGroupId(id);
            for (Assignment a : groupAssignments) {
                List<Submission> subs = submissionRepository.findByAssignmentId(a.getId());
                submissionRepository.deleteAll(subs);
            }
            assignmentRepository.deleteAll(groupAssignments);
            group.getSubjects().clear();
            groupRepository.delete(group);
            redirectAttributes.addFlashAttribute("success", "Группа удалена: " + group.getName());
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", "Не удалось удалить группу: " + e.getMessage());
        }
        return "redirect:/admin/dashboard";
    }

    @PostMapping("/subject/create")
    public String createSubject(@RequestParam String name, RedirectAttributes redirectAttributes) {
        if (name == null || name.isBlank()) {
            redirectAttributes.addFlashAttribute("error", "Название дисциплины не может быть пустым");
            return "redirect:/admin/dashboard";
        }
        String trimmed = name.trim();
        if (subjectRepository.existsByName(trimmed)) {
            redirectAttributes.addFlashAttribute("error", "Дисциплина уже существует");
            return "redirect:/admin/dashboard";
        }
        subjectRepository.save(Subject.builder().name(trimmed).build());
        redirectAttributes.addFlashAttribute("success", "Дисциплина создана: " + trimmed);
        return "redirect:/admin/dashboard";
    }

    @PostMapping("/subject/{id}/rename")
    public String renameSubject(@PathVariable Long id,
                                @RequestParam String name,
                                RedirectAttributes redirectAttributes) {
        try {
            Subject s = subjectRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Дисциплина не найдена"));
            if (name == null || name.isBlank()) {
                redirectAttributes.addFlashAttribute("error", "Название не может быть пустым");
                return "redirect:/admin/dashboard";
            }
            String trimmed = name.trim();
            if (!trimmed.equals(s.getName()) && subjectRepository.existsByName(trimmed)) {
                redirectAttributes.addFlashAttribute("error", "Дисциплина с таким названием уже есть");
                return "redirect:/admin/dashboard";
            }
            s.setName(trimmed);
            subjectRepository.save(s);
            redirectAttributes.addFlashAttribute("success", "Дисциплина переименована: " + trimmed);
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", "Ошибка: " + e.getMessage());
        }
        return "redirect:/admin/dashboard";
    }

    @PostMapping("/subject/{id}/delete")
    @org.springframework.transaction.annotation.Transactional
    public String deleteSubject(@PathVariable Long id, RedirectAttributes redirectAttributes) {
        try {
            Subject s = subjectRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Дисциплина не найдена"));
            // Detach from groups and teachers
            for (Group g : new java.util.ArrayList<>(s.getGroups())) {
                g.getSubjects().remove(s);
            }
            for (User t : new java.util.ArrayList<>(s.getTeachers())) {
                t.getTeachingSubjects().remove(s);
            }
            // Null out subject on any assignment that referenced it
            List<Assignment> all = assignmentRepository.findAll();
            for (Assignment a : all) {
                if (a.getSubject() != null && a.getSubject().getId().equals(id)) {
                    a.setSubject(null);
                    assignmentRepository.save(a);
                }
            }
            subjectRepository.delete(s);
            redirectAttributes.addFlashAttribute("success", "Дисциплина удалена: " + s.getName());
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", "Не удалось удалить: " + e.getMessage());
        }
        return "redirect:/admin/dashboard";
    }

    // Создать группу (с дисциплинами)
    @PostMapping("/group/create")
    @org.springframework.transaction.annotation.Transactional
    public String createGroup(@RequestParam String name,
                              @RequestParam(required = false) List<Long> subjectIds,
                              RedirectAttributes redirectAttributes) {
        if (name == null || name.isBlank()) {
            redirectAttributes.addFlashAttribute("error", "Название группы не может быть пустым");
            return "redirect:/admin/dashboard";
        }
        if (groupRepository.existsByName(name.trim())) {
            redirectAttributes.addFlashAttribute("error", "Группа уже существует");
            return "redirect:/admin/dashboard";
        }
        Group group = Group.builder().name(name.trim()).build();
        if (subjectIds != null && !subjectIds.isEmpty()) {
            group.setSubjects(new java.util.HashSet<>(subjectRepository.findAllById(subjectIds)));
        }
        groupRepository.save(group);
        redirectAttributes.addFlashAttribute("success",
                "Группа создана: " + group.getName() + " (дисциплин: "
                        + (group.getSubjects() == null ? 0 : group.getSubjects().size()) + ")");
        return "redirect:/admin/dashboard";
    }

    @PostMapping("/group/{id}/subjects")
    @org.springframework.transaction.annotation.Transactional
    public String updateGroupSubjects(@PathVariable Long id,
                                      @RequestParam(required = false) List<Long> subjectIds,
                                      RedirectAttributes redirectAttributes) {
        try {
            Group group = groupRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Группа не найдена"));
            group.getSubjects().clear();
            if (subjectIds != null && !subjectIds.isEmpty()) {
                group.getSubjects().addAll(subjectRepository.findAllById(subjectIds));
            }
            groupRepository.save(group);
            redirectAttributes.addFlashAttribute("success",
                    "Дисциплины группы " + group.getName() + " обновлены");
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", "Ошибка: " + e.getMessage());
        }
        return "redirect:/admin/dashboard";
    }

    @PostMapping("/group/{id}/rename")
    public String renameGroup(@PathVariable Long id,
                              @RequestParam String name,
                              RedirectAttributes redirectAttributes) {
        try {
            Group group = groupRepository.findById(id)
                    .orElseThrow(() -> new RuntimeException("Группа не найдена"));
            if (name == null || name.isBlank()) {
                redirectAttributes.addFlashAttribute("error", "Название не может быть пустым");
                return "redirect:/admin/dashboard";
            }
            String trimmed = name.trim();
            if (!trimmed.equals(group.getName()) && groupRepository.existsByName(trimmed)) {
                redirectAttributes.addFlashAttribute("error", "Группа с таким названием уже есть");
                return "redirect:/admin/dashboard";
            }
            group.setName(trimmed);
            groupRepository.save(group);
            redirectAttributes.addFlashAttribute("success", "Группа переименована: " + trimmed);
        } catch (Exception e) {
            redirectAttributes.addFlashAttribute("error", "Ошибка: " + e.getMessage());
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