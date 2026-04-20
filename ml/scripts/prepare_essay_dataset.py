"""
Подготовка датасета эссе: объединение источников, фильтрация по длине,
балансировка классов, стратифицированный train/val/test split 80/10/10.
"""
from pathlib import Path
import pandas as pd
from sklearn.model_selection import train_test_split

RAW = Path(__file__).resolve().parents[1] / "data" / "raw"
OUT = Path(__file__).resolve().parents[1] / "data" / "processed" / "essay"
OUT.mkdir(parents=True, exist_ok=True)

MIN_CHARS = 200
MAX_CHARS = 4000
RANDOM_STATE = 42

# Загружаем всё что есть
sources = []
for name in ("hc3.csv", "gpt_wiki_intro.csv", "m4.csv"):
    path = RAW / name
    if path.exists():
        df = pd.read_csv(path)
        sources.append(df)
        print(f"  + {name}: {len(df)} примеров")

if not sources:
    raise SystemExit("Нет сырых датасетов. Запустите download_hc3.py")

df = pd.concat(sources, ignore_index=True)
df = df.dropna(subset=["text"])
df["text"] = df["text"].astype(str).str.strip()
df = df[df["text"].str.len().between(MIN_CHARS, MAX_CHARS)]
df = df.drop_duplicates(subset=["text"])

# Балансируем классы (downsample до минимального)
min_count = df["label"].value_counts().min()
df = df.groupby("label", group_keys=False).apply(
    lambda g: g.sample(n=min_count, random_state=RANDOM_STATE)
).reset_index(drop=True)

print(f"\nПосле фильтрации и балансировки: {len(df)} примеров")
print(df["label"].value_counts().to_string())

# 80 / 10 / 10 стратифицированно
train, temp = train_test_split(
    df, test_size=0.2, stratify=df["label"], random_state=RANDOM_STATE
)
val, test = train_test_split(
    temp, test_size=0.5, stratify=temp["label"], random_state=RANDOM_STATE
)

train.to_csv(OUT / "train.csv", index=False)
val.to_csv(OUT / "val.csv", index=False)
test.to_csv(OUT / "test.csv", index=False)

print(f"\ntrain: {len(train)}")
print(f"val:   {len(val)}")
print(f"test:  {len(test)}")
print(f"saved to: {OUT}")
