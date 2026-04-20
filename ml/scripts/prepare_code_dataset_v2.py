"""
Prepare code dataset from LTPhong/CSC15011_Detecting_AI-Generated_Code.
Filters Python, balances classes, creates train/val/test split.
Replaces the old CodeSearchNet+Ollama dataset.
"""
from pathlib import Path
import pandas as pd
from sklearn.model_selection import train_test_split

RAW = Path(__file__).resolve().parents[1] / "data" / "raw"
OUT = Path(__file__).resolve().parents[1] / "data" / "processed" / "code"
OUT.mkdir(parents=True, exist_ok=True)

RANDOM_STATE = 42
MAX_SAMPLES_PER_CLASS = 30000  # 60k total - enough for LogReg, fast to train

src = RAW / "ltphong_code.parquet"
if not src.exists():
    raise SystemExit(f"Not found: {src}\nRun download_ltphong.py first")

print("Loading dataset...")
df = pd.read_parquet(src)
print(f"Total: {len(df)} rows")

# Filter Python only (if language column exists)
if "language" in df.columns:
    df = df[df["language"].str.lower() == "python"]
    print(f"Python only: {len(df)}")

# Keep only code and label columns
df = df[["code", "label"]].copy()
df["code"] = df["code"].astype(str).str.strip()

# Filter too short samples
df = df[df["code"].str.len() >= 50]
df = df.drop_duplicates(subset=["code"])
print(f"After filtering (>=50 chars, dedup): {len(df)}")
print(f"Label distribution:\n{df['label'].value_counts()}")

# Balance classes
min_count = min(df["label"].value_counts().min(), MAX_SAMPLES_PER_CLASS)
df = df.groupby("label", group_keys=False).apply(
    lambda g: g.sample(n=min_count, random_state=RANDOM_STATE)
).reset_index(drop=True)
print(f"\nBalanced: {len(df)} ({min_count} per class)")

# Split 80/10/10
train, temp = train_test_split(
    df, test_size=0.2, stratify=df["label"], random_state=RANDOM_STATE
)
val, test = train_test_split(
    temp, test_size=0.5, stratify=temp["label"], random_state=RANDOM_STATE
)

train.to_parquet(OUT / "train.parquet", index=False)
val.to_parquet(OUT / "val.parquet", index=False)
test.to_parquet(OUT / "test.parquet", index=False)

print(f"\ntrain: {len(train)}")
print(f"val:   {len(val)}")
print(f"test:  {len(test)}")
# Also save as CSV with escapechar for backward compatibility
import csv
for name, part in [("train", train), ("val", val), ("test", test)]:
    part.to_csv(OUT / f"{name}.csv", index=False, escapechar="\\", quoting=csv.QUOTE_ALL)
print(f"[OK] Saved to {OUT} (parquet + csv)")
