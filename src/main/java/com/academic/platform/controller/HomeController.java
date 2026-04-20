package com.academic.platform.controller;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class HomeController {

    @GetMapping("/")
    public String root(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()
                || "anonymousUser".equals(authentication.getPrincipal())) {
            return "redirect:/login";
        }
        String role = authentication.getAuthorities().iterator().next().getAuthority();
        return switch (role) {
            case "ROLE_STUDENT" -> "redirect:/student/dashboard";
            case "ROLE_TEACHER" -> "redirect:/teacher/dashboard";
            case "ROLE_ADMIN" -> "redirect:/admin/dashboard";
            default -> "redirect:/login";
        };
    }
}
