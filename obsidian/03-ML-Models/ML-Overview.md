# 🤖 ML модельдер — Жалпы шолу

[[00-Index/Home|← Басты]]

## Екі модель тәсілі

```
┌──────────────┐     ┌─────────────────┐
│   Эссе       │ ──→ │   DistilBERT    │──→ [P(human), P(ai)]
│  (ағылшын)   │     │  fine-tuned     │
└──────────────┘     └─────────────────┘

┌──────────────┐     ┌─────────────────┐
│  Python код  │ ──→ │ TF-IDF+LogReg   │──→ [P(human), P(ai)]
│              │     │    sklearn      │
└──────────────┘     └─────────────────┘
```

## Неліктен екі түрлі тәсіл?

| Себеп | Эссе | Код |
|-------|------|-----|
| Семантика маңызды | ✓ трансформер | — |
| Лексика жеткілікті | — | ✓ TF-IDF |
| Үлкен датасет | ✓ HC3 + GPT-wiki-intro (81K) | ✓ LTPhong (500K) |
| Интерпретация | қиын | оңай |
| Инференс жылдамдығы | 450 мс | 200 мс |

## Модельдердің әрқайсысы

- [[Essay-DistilBERT|Эссе детекторы — DistilBERT]]
- [[Code-TFIDF-LogReg|Код детекторы — TF-IDF+LogReg]]

## Интеграция

- [[ONNX-Integration|ONNX Runtime арқылы]] — бір JVM процесс

## Нәтижелер

- [[Metrics|Толық метрикалар]]

## Файлдар

- `ml/train/train_essay_bert.py` — эссе оқыту
- `ml/train/train_code_logreg.py` — код оқыту
- `ml/export/export_essay_to_onnx.py` — эссе экспорт
- `ml/export/export_code_to_onnx.py` — код экспорт
- `ml/eval/metrics.py` — бағалау
- `src/main/resources/models/` — ONNX файлдар

#ml #overview
