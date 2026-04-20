# 🔒 Қауіпсіздік

[[System-Architecture|← Архитектура]]

## Аутентификация

- **Password hashing:** BCrypt (strength=10)
- **Session-based auth** (Spring Security default)
- **Remember-me** токен қолдау

## Авторизация

### Role-based Access Control (RBAC)

```java
@PreAuthorize("hasRole('TEACHER')")
@GetMapping("/teacher/dashboard")
```

**Рөлдер:**
- `ROLE_STUDENT` — /student/**
- `ROLE_TEACHER` — /teacher/**
- `ROLE_ADMIN` — /admin/**

### URL қорғау

```java
.requestMatchers("/student/**").hasRole("STUDENT")
.requestMatchers("/teacher/**").hasRole("TEACHER")
.requestMatchers("/admin/**").hasRole("ADMIN")
.requestMatchers("/login", "/register", "/css/**").permitAll()
.anyRequest().authenticated()
```

## CSRF қорғау

Spring Security default түрде CSRF token автоматты генерациялайды:
- Форма submit: `_csrf` hidden input қажет
- POST/PUT/DELETE сұраулар CSRF token-сіз 403 қайтарады
- GET сұраулар CSRF-тен бос

## SQL Injection

JPA prepared statements → SQL injection мүмкін емес.

```java
@Query("SELECT s FROM Submission s WHERE s.student.id = :id")
List<Submission> findByStudentId(@Param("id") Long id);
```

## XSS қорғау

Thymeleaf автоматты escape:
```html
<p th:text="${submission.content}"></p>  <!-- Safe -->
```

## Password Policy

- Минимум 6 символ (болашақта 8+ қажет)
- Хаш BCrypt ішінде сақталады
- Plaintext ешқашан базаға түспейді

## Тестілеу нәтижелері

```
✓ Student → /teacher/dashboard  [HTTP 403]
✓ Student → /admin/dashboard    [HTTP 403]
✓ Unauth  → /student/dashboard  [HTTP 302 → /login]
```

Барлық 3 security test сәтті өтті.

#architecture #security
