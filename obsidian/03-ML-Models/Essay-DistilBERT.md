# 📝 Эссе детекторы — DistilBERT

[[ML-Overview|← ML шолу]]

## Модель

- **Base model:** `distilbert-base-uncased`
- **Параметрлер:** 66M (BERT-base 110M-ден 40% аз)
- **Сапа:** BERT-тің 97%-ын сақтайды, 60% жылдам

## Деректер жиыны

**HC3 + GPT-wiki-intro (мультидомен)**
- **HC3** (Hello-SimpleAI/HC3): ~85K сұрақ-жауап стиль — finance, medicine, open_qa, wiki_csai, reddit_eli5
- **GPT-wiki-intro** (aadityaubhat): 30K үлгі — адам жазған Википедия абзацтары vs GPT-3 жасалған абзацтар (**эссе/статья формат**)
- **Неге екі домен:** тек HC3 бойынша оқытылған модель "Q&A детекторы" болып шықты — эссе стилін танымайды.
  GPT-wiki-intro домендік жылжуды жабады.
- **Алдын ала өңдеу:** 200–4000 символ фильтр, дубликаттарды алу,
  екі класс бойынша downsample → **81K балансталған** үлгі
- **Train subsample:** 20 000 (10k human + 10k AI)
- **Eval subsample:** 3 000 (val + test бөлек)
- Train/val/test = 80/10/10 (стратификацияланған)

## Оқыту параметрлері

```python
TrainingArguments(
    output_dir="./runs/essay_bert",
    num_train_epochs=2,
    per_device_train_batch_size=16,
    per_device_eval_batch_size=32,
    learning_rate=2e-5,
    weight_decay=0.01,
    eval_strategy="epoch",
    save_strategy="epoch",
    load_best_model_at_end=True,
    metric_for_best_model="f1",
    fp16=True,  # GTX 1650
)
# max_length=256 токен (truncation)
```

## Архитектура

```
Input Text
    ↓
WordPiece Tokenizer → input_ids, attention_mask
    ↓
DistilBERT Encoder (6 layers, 12 heads, 768 hidden)
    ↓
[CLS] token embedding
    ↓
Linear Classifier (768 → 2)
    ↓
Softmax → [P(human), P(ai)]
```

## Нәтижелер (test split)

| Метрика   | Мән         |
|-----------|-------------|
| Accuracy  | **97.80%**  |
| Precision | **95.90%**  |
| Recall    | **99.87%**  |
| F1-score  | **97.84%**  |
| ROC-AUC   | **99.90%**  |

Дереккөз: `ml/eval/results/essay/metrics.json`

> **Ескерту:** алдыңғы итерация (тек HC3) F1=98.57% берген, бірақ эссе форматында
> сынақтан өтпеген. GPT-wiki-intro қосқаннан кейін модель екі формат бойынша
> валидацияланған. Нақты ChatGPT эссесінде P(AI)≈0.75 (алдыңғы нұсқада 0.001 болатын).

## Inference (Java)

```java
Encoding enc = tokenizer.encode(text);
OrtSession.Result result = session.run(Map.of(
    "input_ids", tensor(enc.getIds()),
    "attention_mask", tensor(enc.getAttentionMask())
));
double[] probs = softmax((float[][])result.get(0).getValue());
// probs[1] = P(AI), probs[0] = P(human)
```

## Export pipeline

```bash
# Python → ONNX
optimum-cli export onnx \
    --model ./runs/essay_bert/final \
    --task text-classification \
    ./onnx_out
```

## Файлдар

- 📜 `ml/scripts/prepare_essay_dataset.py`
- 📜 `ml/train/train_essay_bert.py`
- 📜 `ml/export/export_essay_to_onnx.py`
- 💾 `src/main/resources/models/essay_model.onnx` (~256 MB)
- 💾 `src/main/resources/models/essay_tokenizer/` (tokenizer.json, vocab, т.б.)
- ☕ `src/main/java/.../service/EssayDetectorService.java`

#ml #essay #distilbert
