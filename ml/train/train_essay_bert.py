"""
Fine-tune DistilBERT для бинарной классификации human (0) vs AI (1) на англ. эссе.
Сохраняет модель в ml/runs/essay_bert/ и метрики в ml/eval/results/essay/.
"""
import os
import random
import sys
from pathlib import Path
import numpy as np
import pandas as pd
import torch
from datasets import Dataset

SEED = 42
random.seed(SEED)
np.random.seed(SEED)
torch.manual_seed(SEED)
torch.cuda.manual_seed_all(SEED)
os.environ["PYTHONHASHSEED"] = str(SEED)
from transformers import (
    AutoTokenizer,
    AutoModelForSequenceClassification,
    TrainingArguments,
    Trainer,
    DataCollatorWithPadding,
)

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from eval.metrics import compute_binary_metrics, save_classification_report

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "processed" / "essay"
RUN_DIR = ROOT / "runs" / "essay_bert"
RESULTS = ROOT / "eval" / "results" / "essay"
RESULTS.mkdir(parents=True, exist_ok=True)

MODEL_NAME = "distilbert-base-uncased"
MAX_LENGTH = 256
BATCH_SIZE = 16
EPOCHS = 2
LR = 2e-5
# GTX 1650 — entry-level, без tensor cores. Оптимизируем под ~1 час на всё.
TRAIN_SUBSAMPLE = 20000
EVAL_SUBSAMPLE = 3000
RANDOM_STATE = 42


def load_split(name: str, subsample: int | None = None) -> Dataset:
    df = pd.read_csv(DATA / f"{name}.csv")[["text", "label"]]
    df["label"] = df["label"].astype(int)
    if subsample is not None and len(df) > subsample:
        df = df.groupby("label", group_keys=False).apply(
            lambda g: g.sample(n=subsample // 2, random_state=RANDOM_STATE)
        ).reset_index(drop=True).sample(frac=1, random_state=RANDOM_STATE).reset_index(drop=True)
    return Dataset.from_pandas(df, preserve_index=False)


def main():
    print(f"Загрузка токенизатора и модели: {MODEL_NAME}")
    tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_NAME,
        num_labels=2,
        id2label={0: "human", 1: "ai"},
        label2id={"human": 0, "ai": 1},
    )

    train_ds = load_split("train", subsample=TRAIN_SUBSAMPLE)
    val_ds = load_split("val", subsample=EVAL_SUBSAMPLE)
    test_ds = load_split("test", subsample=EVAL_SUBSAMPLE)
    print(f"train: {len(train_ds)}, val: {len(val_ds)}, test: {len(test_ds)}")

    def tokenize(batch):
        return tokenizer(
            batch["text"],
            truncation=True,
            max_length=MAX_LENGTH,
        )

    train_ds = train_ds.map(tokenize, batched=True, remove_columns=["text"])
    val_ds = val_ds.map(tokenize, batched=True, remove_columns=["text"])
    test_ds = test_ds.map(tokenize, batched=True, remove_columns=["text"])

    collator = DataCollatorWithPadding(tokenizer=tokenizer)

    def compute_metrics(eval_pred):
        logits, labels = eval_pred
        preds = np.argmax(logits, axis=-1)
        probs = torch.softmax(torch.tensor(logits), dim=-1).numpy()[:, 1]
        return compute_binary_metrics(labels, preds, probs)

    args = TrainingArguments(
        output_dir=str(RUN_DIR),
        num_train_epochs=EPOCHS,
        per_device_train_batch_size=BATCH_SIZE,
        per_device_eval_batch_size=BATCH_SIZE * 2,
        learning_rate=LR,
        weight_decay=0.01,
        eval_strategy="epoch",
        save_strategy="epoch",
        load_best_model_at_end=True,
        metric_for_best_model="f1",
        greater_is_better=True,
        logging_steps=50,
        save_total_limit=2,
        report_to="none",
        fp16=torch.cuda.is_available(),
    )

    trainer = Trainer(
        model=model,
        args=args,
        train_dataset=train_ds,
        eval_dataset=val_ds,
        tokenizer=tokenizer,
        data_collator=collator,
        compute_metrics=compute_metrics,
    )

    print("Начинаю обучение...")
    trainer.train()

    print("\nОценка на test:")
    test_metrics = trainer.evaluate(test_ds)
    print(test_metrics)

    # Предсказания + детальный отчёт
    preds = trainer.predict(test_ds)
    y_true = preds.label_ids
    y_prob = torch.softmax(torch.tensor(preds.predictions), dim=-1).numpy()[:, 1]
    y_pred = np.argmax(preds.predictions, axis=-1)
    save_classification_report(y_true, y_pred, y_prob, RESULTS, model_name="essay_bert")

    # Сохраняем финальную модель
    final_dir = RUN_DIR / "final"
    trainer.save_model(str(final_dir))
    tokenizer.save_pretrained(str(final_dir))
    print(f"\n[OK] Модель сохранена в {final_dir}")


if __name__ == "__main__":
    main()
