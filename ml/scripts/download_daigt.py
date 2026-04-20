"""Download DAIGT v2 (LLM — Detect AI Generated Text, Kaggle → HF mirror)
and normalize to (text, label, source) CSV.

Note: original dataset 'thedrcat/daigt-v2-train-dataset' is no longer on HF.
Using 'Yunij/kaggle-comp-daigt' which is the same Kaggle DAIGT v2 competition
data (44k rows, columns: text, label, source, ...).
"""
from pathlib import Path
import pandas as pd
from datasets import load_dataset

OUT = Path(__file__).resolve().parents[1] / "data" / "raw"
OUT.mkdir(parents=True, exist_ok=True)
DEST = OUT / "daigt.csv"

print("Loading Yunij/kaggle-comp-daigt ...")
ds = load_dataset("Yunij/kaggle-comp-daigt", split="train")
df = ds.to_pandas()

if "label" not in df.columns and "generated" in df.columns:
    df = df.rename(columns={"generated": "label"})
df["label"] = df["label"].astype(int)
df["source"] = "daigt"
df = df[["text", "label", "source"]].dropna()
df["text"] = df["text"].astype(str).str.strip()

print(f"rows={len(df)}  class_counts={df['label'].value_counts().to_dict()}")
df.to_csv(DEST, index=False)
print(f"saved -> {DEST}")
