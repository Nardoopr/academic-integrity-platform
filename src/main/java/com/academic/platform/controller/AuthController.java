package com.academic.platform.controller;

import com.academic.platform.repository.GroupRepository;
import com.academic.platform.service.AuthService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.support.RedirectAttributes;

@Controller
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final GroupRepository groupRepository;

    @GetMapping("/login")
    public String loginPage(@RequestParam(required = false) String error, Model model) {
        if (error != null) {
            model.addAttribute("error", "Неверный email или пароль");
        }
        return "auth/login";
    }

    @GetMapping("/register")
    public String registerPage(Model model) {
        model.addAttribute("groups", groupRepository.findAll());
        return "auth/register";
    }

    @PostMapping("/register/student")
    public String registerStudent(
            @RequestParam String fullName,
            @RequestParam String email,
            @RequestParam String password,
            @RequestParam Long groupId,
            RedirectAttributes redirectAttributes) {
        try {
            authService.registerStudent(fullName, email, password, groupId);
            redirectAttributes.addFlashAttribute("success", "Регистрация прошла успешно!");
            return "redirect:/login";
        } catch (Exception e) {
            // Теперь видим точную ошибку
            System.out.println("ОШИБКА РЕГИСТРАЦИИ: " + e.getMessage());
            e.printStackTrace();
            redirectAttributes.addFlashAttribute("error", e.getMessage());
            return "redirect:/register";
        }
    }
}