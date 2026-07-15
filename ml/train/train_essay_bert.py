"""
Fine-tune DistilBERT для бинарной классификации human (0) vs AI (1) на англ. эссе.
Сохраняет модель в ml/runs/essay_bert/ и метрики в ml/eval/results/essay/.

Пути параметризованы для версий датасета:
  python train_essay_bert.py --data .../essay_v4 --run-dir .../essay_bert_v4 \
      --results .../essay_v4 --extra-eval v3_test=.../essay_v3/test.csv
"""
import argparse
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

_ap = argparse.ArgumentParser()
_ap.add_argument("--data", default=str(ROOT / "data" / "processed" / "essay_v3"))
_ap.add_argument("--run-dir", default=str(ROOT / "runs" / "essay_bert"))
_ap.add_argument("--results", default=str(ROOT / "eval" / "results" / "essay"))
_ap.add_argument("--extra-eval", action="append", default=[],
                 help="дополнительные eval-наборы: name=path/to.csv (повторяемый)")
_ap.add_argument("--resume", action="store_true",
                 help="продолжить с последнего чекпойнта в --run-dir")
_args = _ap.parse_args()

DATA = Path(_args.data)
RUN_DIR = Path(_args.run_dir)
RESULTS = Path(_args.results)
RESULTS.mkdir(parents=True, exist_ok=True)

MODEL_NAME = "distilbert-base-uncased"
MAX_LENGTH = 384
BATCH_SIZE = 8
GRAD_ACCUM = 2
EPOCHS = 3
LR = 2e-5
# v3: use full balanced dataset (~50k train); no subsample.
TRAIN_SUBSAMPLE = None
EVAL_SUBSAMPLE = None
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
        gradient_accumulation_steps=GRAD_ACCUM,
        learning_rate=LR,
        weight_decay=0.01,
        # steps вместо epoch: без промежуточных чекпойнтов сбой питания/сна
        # на ~5-часовой эпохе теряет всё (случилось на первом запуске v4)
        eval_strategy="steps",
        eval_steps=1600,
        save_strategy="steps",
        save_steps=1600,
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
    has_checkpoint = _args.resume and any(RUN_DIR.glob("checkpoint-*"))
    if _args.resume and not has_checkpoint:
        print("  [resume] чекпойнтов нет — старт с нуля")
    trainer.train(resume_from_checkpoint=has_checkpoint)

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

    # v3: per-source F1 and adversarial eval into metrics.json
    import json

    def eval_split(csv_path: Path, tag: str):
        if not csv_path.exists():
            print(f"  [skip] {csv_path}")
            return None
        df = pd.read_csv(csv_path)
        if len(df) == 0 or df["label"].nunique() < 2:
            print(f"  [skip] {csv_path} empty or single-class")
            return None
        ds = Dataset.from_pandas(df[["text", "label"]], preserve_index=False).map(
            tokenize, batched=True, remove_columns=["text"]
        )
        preds = trainer.predict(ds)
        y_true = preds.label_ids
        y_prob = torch.softmax(torch.tensor(preds.predictions), dim=-1).numpy()[:, 1]
        y_pred = np.argmax(preds.predictions, axis=-1)
        m = compute_binary_metrics(y_true, y_pred, y_prob)
        m["_n"] = int(len(df))
        print(f"  {tag}: {m}")
        return m

    all_metrics = {}
    all_metrics["test_overall"] = eval_split(DATA / "test.csv", "test_overall")
    all_metrics["test_adversarial"] = eval_split(DATA / "test_adversarial.csv", "test_adversarial")

    # Дополнительные eval-наборы (например, v3-тест для сравнения с прошлой моделью)
    for spec in _args.extra_eval:
        name, _, path = spec.partition("=")
        if not path:
            print(f"  [skip] bad --extra-eval spec: {spec}")
            continue
        all_metrics[name] = eval_split(Path(path), name)

    test_df = pd.read_csv(DATA / "test.csv")
    for src in test_df["source"].unique():
        sub = test_df[test_df["source"] == src]
        if len(sub) < 20 or sub["label"].nunique() < 2:
            continue
        ds = Dataset.from_pandas(sub[["text", "label"]], preserve_index=False).map(
            tokenize, batched=True, remove_columns=["text"]
        )
        p = trainer.predict(ds)
        yp = np.argmax(p.predictions, axis=-1)
        ypr = torch.softmax(torch.tensor(p.predictions), dim=-1).numpy()[:, 1]
        m = compute_binary_metrics(p.label_ids, yp, ypr)
        m["_n"] = int(len(sub))
        all_metrics[f"test_{src}"] = m
        print(f"  test_{src}: {m}")

    with open(RESULTS / "metrics.json", "w", encoding="utf-8") as f:
        json.dump(all_metrics, f, indent=2)
    print(f"\n[OK] metrics.json written with per-source + adversarial breakdown")


if __name__ == "__main__":
    main()
