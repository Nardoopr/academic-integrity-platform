# 🗄️ Деректер базасының құрылымы

[[System-Architecture|← Архитектура]]

## ERD

```
┌─────────────┐       ┌────────────┐
│    Group    │◄──1───│    User    │
│  id (PK)    │       │  id (PK)   │
│  name       │       │  email     │
└─────────────┘       │  password  │
       ▲              │  role ENUM │
       │              │  groupId   │
       │              └──────┬─────┘
       │                     │
       │                     │ 1
       │ 1                   │
       │                     ▼ M
┌──────┴──────┐       ┌──────────────┐
│ Assignment  │◄──M───│  Submission  │
│ id (PK)     │       │ id (PK)      │
│ title       │       │ content      │
│ type ENUM   │       │ aiScore      │
│ groupId     │       │ aiWrittenPct │
│ deadline    │       │ feedback     │
└─────────────┘       │ grade        │
                      │ studentId    │
                      │ assignmentId │
                      └──────────────┘
```

## Кестелер

### `users`
| Баған | Тип | Ескертпе |
|-------|-----|----------|
| id | BIGSERIAL PK | |
| email | VARCHAR UNIQUE | |
| password | VARCHAR | BCrypt хеш |
| full_name | VARCHAR | |
| role | ENUM | STUDENT, TEACHER, ADMIN |
| group_id | BIGINT FK | nullable |

### `groups`
| Баған | Тип |
|-------|-----|
| id | BIGSERIAL PK |
| name | VARCHAR UNIQUE |

### `assignments`
| Баған | Тип |
|-------|-----|
| id | BIGSERIAL PK |
| title | VARCHAR |
| description | TEXT |
| subject | VARCHAR |
| type | ENUM (ESSAY, CODE) |
| group_id | BIGINT FK |
| deadline | TIMESTAMP |

### `submissions`
| Баған | Тип | Ескертпе |
|-------|-----|----------|
| id | BIGSERIAL PK | |
| content | TEXT | жұмыстың толық мәтіні |
| student_id | BIGINT FK | |
| assignment_id | BIGINT FK | |
| ai_score | DOUBLE | 0–100 |
| ai_written_percent | DOUBLE | 0–100 |
| ai_feedback | TEXT | |
| ai_indicators | TEXT | |
| human_indicators | TEXT | |
| ai_recommendation | TEXT | |
| grade | INTEGER | оқытушы қойған |
| submitted_at | TIMESTAMP | |

## Hibernate `ddl-auto`

`spring.jpa.hibernate.ddl-auto=update` — entity өзгерсе, Hibernate автоматты миграция жасайды.

#architecture #database
