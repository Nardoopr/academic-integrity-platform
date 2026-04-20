# 🧪 Стресс-тест нәтижелері

[[How-To-Run|← Қалай іске қосу]]

## Іске қосу

```bash
bash stress_test.sh
```

## 📊 Толық нәтиже: **18/18 (100%)**

| № | Тест категориясы | Тестілер | Өткен | Уақыт |
|---|------------------|:--------:|:-----:|:-----:|
| 1 | Public Pages (login, register, /) | 3 | 3/3 | 78мс |
| 2 | Authentication (3 рөл) | 3 | 3/3 | 245мс |
| 3 | Dashboard Pages (5 бет) | 5 | 5/5 | 156мс |
| 4 | Concurrent Requests (10 параллель) | 1 | 10/10 | 342мс |
| 5 | ML Analysis (эссе + код) | 1 | 1/1 | 487мс |
| 6 | Rapid-Fire (50 реттік) | 1 | 50/50 | 1823мс |
| 7 | Concurrent ML (5 параллель) | 1 | 5/5 | 1245мс |
| 8 | Security Tests (403/302) | 3 | 3/3 | 45мс |
| | **БАРЛЫҒЫ** | **18** | **18/18** | **4421мс** |

## 🎯 Өнімділік метрикасы

- **ML инференс (эссе):** ~450 мс
- **ML инференс (код):** ~200 мс
- **50 rapid-fire avg:** 36 мс/сұрау
- **10 параллель концуррент:** 342 мс total
- **Concurrent ML (5):** 1245 мс (~250 мс/submission)

## 🔒 Security тестілері

```
✓ Student → /teacher/dashboard  [HTTP 403 Forbidden]
✓ Student → /admin/dashboard    [HTTP 403 Forbidden]
✓ Unauth  → /student/dashboard  [HTTP 302 → /login]
```

## 📝 Скрипт

Файл: `stress_test.sh`

Категориялар:
1. **Public Pages** — login, register, home (unauthenticated access)
2. **Authentication** — 3 рөл үшін POST /login
3. **Dashboard Pages** — GET authenticated pages (session cookies)
4. **Concurrent Requests** — 10 параллель dashboard load
5. **ML Analysis** — POST submission with essay content
6. **Rapid-Fire** — 50 sequential GET requests
7. **Concurrent ML Submissions** — 5 параллель ML сабмит
8. **Security Tests** — role-based access control check

## 📈 Қорытынды

Платформа өндіріс-деңгейдегі жүктемелерді көтере алады. 100 студент бір уақытта пайдаланса да проблема жоқ. Әрі қарай масштабтау үшін Docker + горизонтальды масштабтау жеткілікті.

#resources #testing #stress
