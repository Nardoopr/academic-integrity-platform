# ML Pipeline — Academic Integrity Platform

Обучение двух моделей для детекции AI-сгенерированных студенческих работ:

1. **Эссе (English)** — DistilBERT fine-tuned на HC3 / GPT-wiki-intro
2. **Код (Python)** — TF-IDF + Logistic Regression на CodeSearchNet + AI-generated

Обе модели экспортируются в **ONNX** и подключаются к Spring Boot приложению через `onnxruntime` — без отдельного Python-сервиса в рантайме.

## Установка

```bash
cd ml
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # Linux/macOS
pip install -r requirements.txt
```

## Пайплайн эссе

```bash
# 1. Скачать датасет HC3 (~24k пар human/ChatGPT, English)
python scripts/download_hc3.py

# 2. Подготовить train/val/test split
python scripts/prepare_essay_dataset.py

# 3. Обучить DistilBERT (GPU рекомендуется, но CPU тоже работает)
python train/train_essay_bert.py

# 4. Экспортировать обученную модель в ONNX
python export/export_essay_to_onnx.py
# → src/main/resources/models/essay_model.onnx + essay_tokenizer/
```

## Perplexity-канал (второй канал детекции эссе)

BERT-классификатор детектирует **стиль** — и поэтому ошибается на формально
пишущих людях (false positive) и «хуманизированном» ИИ (false negative).
Второй канал смотрит на **статистику токенов**: GPT-2 124M считает
Fast-DetectGPT discrepancy (Bao et al., 2024) и перплексию — насколько
выбор токенов «слишком предсказуем» для языковой модели. Канал zero-shot,
на датасете не обучается. Итоговый скор — калиброванная логистическая
комбинация двух каналов.

```bash
# 1. Экспортировать GPT-2 в ONNX int8 (~125MB)
python export/export_gpt2_lm_to_onnx.py
# → src/main/resources/models/gpt2_lm.onnx + gpt2_tokenizer/

# 2. Откалибровать ансамбль (нужны данные essay_v3)
python train/calibrate_essay_ensemble.py
# → src/main/resources/models/essay_ensemble.json (коэффициенты + метрики)
```

Java-инференс канала — `PerplexityDetectorService`; математика 1:1 с
`calibrate_essay_ensemble.py` (паритет закреплён тестом
`PerplexityDetectorServiceTest#matchesPythonReferencePipeline`).

## Пайплайн кода

```bash
# 1. Скачать human Python код из CodeSearchNet
python scripts/download_codesearchnet.py

# 2. Сгенерировать AI-версии через локальный Ollama (требует `ollama run codellama`)
python scripts/generate_ai_code.py

# 3. Подготовить train/val/test split
python scripts/prepare_code_dataset.py

# 4. Обучить sklearn pipeline (TF-IDF + LogReg)
python train/train_code_logreg.py

# 5. Экспортировать весь pipeline в ONNX (через skl2onnx)
python export/export_code_to_onnx.py
# → src/main/resources/models/code_model.onnx
```

## Метрики

После каждого обучения `eval/metrics.py` автоматически сохраняет:
- Confusion matrix
- Precision / Recall / F1 / Accuracy
- ROC curve + AUC
- Отчёт в `eval/results/`

Эти артефакты используются для отчётов о качестве моделей и отслеживания регрессий между версиями.

## Правильность на реальных данных (`eval/correctness_eval.py`)

Главное — не цифра на бенчмарке, а **правильность на ваших данных и отсутствие
ложных обвинений человека**. Выгрузите размеченные преподавателями работы из
админки (`/admin/labeled-data.csv`) и прогоните:

```bash
python eval/correctness_eval.py --csv labeled-data.csv --max-fpr 0.02
```

Скрипт переоценивает работы той же chunk-and-aggregate логикой, что и платформа
(без обрезки текста), делает sweep порогов и рекомендует порог, удерживающий долю
ложных срабатываний (FPR) в бюджете — потому что ошибочно обвинить человека
дороже, чем пропустить ИИ. Так замыкается петля: метки учителей → измеренная
правильность → выбранный порог.

## Большой бенчмарк (`eval/benchmark.py`)

Крупномасштабная оценка детектора на сбалансированном наборе с упором на ложные
срабатывания (обвинение человека). Реальный режим читает
`data/processed/<task>/test.csv`, сэмплит нужный сплит, прогоняет ONNX-модель и
печатает: sweep порогов, рекомендованный порог под бюджет FPR, разбивку по
источникам, и примеры FP/FN.

```bash
# на вашей машине с моделью и данными:
python eval/benchmark.py --task essay --n-ai 2000 --n-human 3000 --max-fpr 0.02
python eval/benchmark.py --task code  --n-ai 2000 --n-human 3000 --max-fpr 0.05

# демонстрация формата без модели (синтетические, НЕ настоящие оценки):
python eval/benchmark.py --task essay --synthetic --n-ai 2000 --n-human 3000
```

Отчёты сохраняются в `eval/results/benchmark_<task>.{md,json}`.

## Дообучение champion/challenger (`train/retrain.py`)

Один виток петли: выгруженные метки учителей → дообучение → проверка на холдауте →
**замена модели только если не вырос FPR (ложные обвинения) и не упал recall**.
Переиспользует существующие train/export-скрипты и scorer из `benchmark.py`.

```bash
# сухой прогон: улучшат ли новые метки код-детектор?
python train/retrain.py --task code --labeled labeled-data.csv

# реально заменить модель, если гейт пройден (иначе откат к старой)
python train/retrain.py --task code --labeled labeled-data.csv --promote

# эссе (тяжело: запускает fine-tune DistilBERT на GPU)
python train/retrain.py --task essay --labeled labeled-data.csv --promote
```

Гейт промоушена приоритезирует «не обвинять человека»: челленджер не публикуется,
если его FPR выше бюджета или хуже чемпиона, либо если упал recall. По умолчанию —
сухой прогон (старая модель восстанавливается); замена только с `--promote`.

## Структура

```
ml/
├── data/
│   ├── raw/            # Сырые скачанные датасеты
│   └── processed/      # train.csv / val.csv / test.csv для каждой задачи
├── scripts/            # Подготовка данных
├── train/              # Обучение моделей
├── export/             # Экспорт в ONNX
├── eval/               # Метрики и визуализация
└── runs/               # Чекпоинты и логи обучения
```
