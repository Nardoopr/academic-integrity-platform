# 📗 2-тарау — Жобалау және әзірлеу

[[Thesis-Overview|← Шолу]]

## 2.1 Жүйенің функционалдық талаптары

**Рөлдер:**
- 👨‍🎓 Студент — жұмыс тапсыру, нәтижелерді көру
- 👨‍🏫 Оқытушы — тапсырма жасау, жұмыстарды бағалау, ML нәтижелері
- 👨‍💼 Әкімші — топтар, пайдаланушылар басқару

**MVC pattern:** Controller → Service → Repository → Entity

## 2.2 Деректер базасы

```
User (id, email, password, role, groupId)
  ↓
Group (id, name)
  ↓
Assignment (id, title, type ENUM, groupId, deadline)
  ↓
Submission (id, content, aiScore, aiWrittenPercent, feedback, grade)
```

## 2.3 ML модельдер

- [[03-ML-Models/Essay-DistilBERT|Эссе детекторы]] — DistilBERT
- [[03-ML-Models/Code-TFIDF-LogReg|Код детекторы]] — TF-IDF + LogReg

## 2.4 [[03-ML-Models/ONNX-Integration|ONNX Runtime интеграция]]

- Python → ONNX → Java
- 1 JVM процесс, сыртқы сервер жоқ
- DJL HuggingFace Tokenizers

## 2.5 Қауіпсіздік

- Spring Security 6
- BCrypt password hashing
- CSRF tokens
- Role-based access (@PreAuthorize)
- SQL injection қорғау (JPA prepared statements)

#thesis #chapter2 #architecture
