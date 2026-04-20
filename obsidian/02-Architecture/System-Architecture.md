# 🏗️ Жүйе архитектурасы

[[00-Index/Home|← Басты]]

## High-level диаграмма

```
┌─────────────┐    HTTPS    ┌──────────────────┐
│  Browser    │ ──────────→ │   Spring Boot    │
│ (Bootstrap) │             │  MVC + Security  │
└─────────────┘             └────────┬─────────┘
                                     │
                   ┌─────────────────┼─────────────────┐
                   ▼                 ▼                 ▼
            ┌──────────┐      ┌─────────────┐   ┌────────────┐
            │Thymeleaf │      │ PostgreSQL  │   │  ONNX RT   │
            │ Templates│      │  (JPA/HB)   │   │ (inference)│
            └──────────┘      └─────────────┘   └──────┬─────┘
                                                       │
                                              ┌────────┴────────┐
                                              ▼                 ▼
                                       ┌────────────┐   ┌──────────────┐
                                       │ DistilBERT │   │ TF-IDF+LogReg│
                                       │ essay.onnx │   │  code.onnx   │
                                       └────────────┘   └──────────────┘
```

## Қабаттар

### 1. Presentation (UI)
- Thymeleaf templates
- Bootstrap 5.3
- Responsive CSS

### 2. Controller
- `HomeController` — redirect logic
- `AuthController` — login/register
- `StudentController` — dashboard, submit, profile
- `TeacherController` — assignments, submissions, grading
- `AdminController` — users, groups management

### 3. Service (Business Logic)
- `SubmissionService` — жұмысты сақтау + ML инвокация
- `SubmissionAnalysisService` — фасад (эссе/код бойынша routing)
- `EssayDetectorService` — DistilBERT ONNX
- `CodeDetectorService` — TF-IDF+LogReg ONNX
- `UserService`, `GroupService` — CRUD

### 4. Repository (Data Access)
- Spring Data JPA
- `UserRepository`, `SubmissionRepository`, т.б.

### 5. Domain (Entity)
- `User`, `Group`, `Assignment`, `Submission`
- Enums: `Role`, `AssignmentType`

## Байланысты

- [[Database-Schema|Деректер базасы]]
- [[Tech-Stack|Технологиялар стегі]]
- [[Security|Қауіпсіздік]]
- [[03-ML-Models/ONNX-Integration|ONNX интеграция]]

#architecture #design
