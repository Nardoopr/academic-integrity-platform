"""
Подготовка датасета кода: объединение human (CodeSearchNet) + ai (Ollama),
фильтрация, балансировка, train/val/test 80/10/10.
"""
from pathlib import Path
import pandas as pd
from sklearn.model_selection import train_test_split

RAW = Path(__file__).resolve().parents[1] / "data" / "raw"
OUT = Path(__file__).resolve().parents[1] / "data" / "processed" / "code"
OUT.mkdir(parents=True, exist_ok=True)

RANDOM_STATE = 42

human_path = RAW / "code_human.csv"
ai_path = RAW / "code_ai.csv"

if not human_path.exists():
    raise SystemExit("Нет code_human.csv. Запустите download_codesearchnet.py")
if not ai_path.exists():
    raise SystemExit("Нет code_ai.csv. Запустите generate_ai_code.py")

human = pd.read_csv(human_path)[["code", "label"]]
ai = pd.read_csv(ai_path)[["code", "label"]]

df = pd.concat([human, ai], ignore_index=True)
df = df.dropna(subset=["code"])
df["code"] = df["code"].astype(str).str.strip()
df = df[df["code"].str.len() >= 50]
df = df.drop_duplicates(subset=["code"])

# Балансировка
min_count = df["label"].value_counts().min()
df = df.groupby("label", group_keys=False).apply(
    lambda g: g.sample(n=min_count, random_state=RANDOM_STATE)
).reset_index(drop=True)

print(f"После фильтрации: {len(df)} примеров")
print(df["label"].value_counts().to_string())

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
