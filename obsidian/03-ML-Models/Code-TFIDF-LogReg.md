# 💻 Код детекторы — TF-IDF + LogReg

[[ML-Overview|← ML шолу]]

## Модель

**sklearn Pipeline:**
```
TfidfVectorizer(analyzer='word', ngram_range=(1, 1),
                min_df=2, max_df=0.95,
                max_features=50000, sublinear_tf=True)
    ↓
LogisticRegression(C=4.0, max_iter=1000, n_jobs=-1)
```

> Неге word unigram, char emes? skl2onnx char_wb-ты толық қолдамайды
> (StringTensorType проблемалары). Word 1-gram + `sublinear_tf` сапа бойынша
> жақын нәтиже береді және ONNX-қа толығымен экспортталады.

## Неліктен классикалық ML, нейросетка емес?

| Критерий | TF-IDF+LogReg | Neural |
|----------|---------------|--------|
| Интерпретация | ✅ оңай | ❌ қиын |
| Оқыту жылдамдығы | минут | сағат |
| Инференс | **~200мс** | ~500мс+ |
| GPU талап | ❌ | ✅ |
| Точность | 87% | 90%+ |
| Диплом үшін | ✅ түсіндіруге жеңіл | — |

## Деректер жиыны

**LTPhong/CSC15011_Detecting_AI-Generated_Code** (HuggingFace)
- ~500K шикі Python код үлгілері (≈261K AI + ≈238K human)
- Human код: GitHub open-source
- AI код: Qwen2.5-Coder модельдер сериясы
- **Алдын ала өңдеу:** тек Python, ≥50 символ, дубликаттарды алып тастау,
  класс бойынша 30 000-нан балансировка → **60 000 үлгі**
- Train/val/test = 80/10/10 (стратификацияланған)

## Features

**Word unigrams:**
- `def`, `return`, `self`, `import`, ...
- Кілт сөздердің жиілігі (sublinear TF-мен тегістелген)
- `min_df=2` — сирек token-дерді алып тастау
- `max_df=0.95` — тым жиі token-дерді алып тастау
- `max_features=50 000` — өлшемді бақылау

## Оқыту

```python
pipeline = Pipeline([
    ("tfidf", TfidfVectorizer(
        analyzer="word",
        ngram_range=(1, 1),
        token_pattern=r"\b\w+\b",
        min_df=2, max_df=0.95,
        max_features=50000,
        sublinear_tf=True,
    )),
    ("clf", LogisticRegression(
        C=4.0,
        max_iter=1000,
        n_jobs=-1,
    )),
])
pipeline.fit(X_train, y_train)
```

## Нәтижелер (test split)

| Метрика   | Мән         |
|-----------|-------------|
| Accuracy  | **87.98%**  |
| Precision | **93.61%**  |
| Recall    | **81.53%**  |
| F1-score  | **87.15%**  |
| ROC-AUC   | **93.86%**  |

Дереккөз: `ml/eval/results/code/metrics.json`

## ONNX экспорт

```python
initial_type = [("input", StringTensorType([None, 1]))]
onnx_model = convert_sklearn(
    pipeline,
    initial_types=initial_type,
    target_opset=12,
)
```

Pipeline толығымен ONNX графіне экспортталады → Java-да тек сырғыма код беру жеткілікті.

## Файлдар

- 📜 `ml/scripts/prepare_code_dataset_v2.py`
- 📜 `ml/train/train_code_logreg.py`
- 📜 `ml/export/export_code_to_onnx.py`
- 💾 `src/main/resources/models/code_model.onnx`
- ☕ `src/main/java/.../service/CodeDetectorService.java`

#ml #code #tfidf #logreg
