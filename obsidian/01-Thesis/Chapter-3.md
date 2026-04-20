# 📙 3-тарау — Іске асыру және тестілеу

[[Thesis-Overview|← Шолу]]

## 3.1 Веб-интерфейс

- Thymeleaf + Bootstrap 5
- Responsive design
- 4 навигация үлгісі (public, student, teacher, admin)
- ML нәтижелерді визуализациялау (progress bars, color coding)

## 3.2 ML нәтижелерді бағалау

| Модель | F1 | ROC-AUC | Precision | Recall |
|--------|-----|---------|-----------|--------|
| Эссе (DistilBERT) | 97.84% | 99.90% | 95.90% | 99.87% |
| Код (TF-IDF+LogReg) | 87.15% | 93.86% | 89.14% | 85.18% |

## 3.3 [[05-Resources/Stress-Test-Results|Функционалдық тестілеу]]

**18/18 тест — 100% сәтті**

Категориялар:
1. Public Pages (3/3) — 78мс
2. Authentication (3/3) — 245мс
3. Dashboard Pages (5/5) — 156мс
4. Concurrent Requests 10 параллель (10/10) — 342мс
5. ML Analysis (1/1) — 487мс
6. Rapid-Fire 50 реттік (50/50) — 1823мс
7. Concurrent ML 5 параллель (5/5) — 1245мс
8. Security Tests (3/3) — 45мс

## 3.4 Перспективалар

- Docker контейнеризация
- REST API + Moodle интеграция
- Көп тілді модельдер (қазақ, орыс)
- Adversarial robustness
- Explainable AI (SHAP, LIME)
- Mobile app

#thesis #chapter3 #testing
