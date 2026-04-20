package com.academic.platform.config;

import com.academic.platform.service.UserDetailsServiceImpl;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final UserDetailsServiceImpl userDetailsService;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(
            AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .authorizeHttpRequests(auth -> auth
                        // Эти страницы доступны всем
                        .requestMatchers("/", "/login", "/register", "/register/**", "/css/**", "/js/**").permitAll()
                        // Только для студентов
                        .requestMatchers("/student/**").hasRole("STUDENT")
                        // Только для учителей
                        .requestMatchers("/teacher/**").hasRole("TEACHER")
                        // Только для админа
                        .requestMatchers("/admin/**").hasRole("ADMIN")
                        .anyRequest().authenticated()
                )
                .formLogin(form -> form
                        .loginPage("/login")
                        .loginProcessingUrl("/login")
                        .successHandler((request, response, authentication) -> {
                            // После входа перенаправляем по роли
                            var authorities = authentication.getAuthorities();
                            String role = authorities == null
                                    ? ""
                                    : authorities.stream()
                                        .findFirst()
                                        .map(a -> a.getAuthority())
                                        .orElse("");
                            if (role.equals("ROLE_STUDENT")) {
                                response.sendRedirect("/student/dashboard");
                            } else if (role.equals("ROLE_TEACHER")) {
                                response.sendRedirect("/teacher/dashboard");
                            } else if (role.equals("ROLE_ADMIN")) {
                                response.sendRedirect("/admin/dashboard");
                            } else {
                                response.sendRedirect("/");
                            }
                        })
                        .failureUrl("/login?error=true")
                        .permitAll()
                )
                .logout(logout -> logout
                        .logoutUrl("/logout")
                        .logoutSuccessUrl("/login")
                        .permitAll()
                );

        return http.build();
    }
}