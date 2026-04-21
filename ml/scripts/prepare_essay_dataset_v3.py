"""Build essay_v3 dataset.

Inputs: ml/data/raw/{daigt,raid,hc3,gpt_wiki_intro}.csv (each with text,label,source)
Outputs: ml/data/processed/essay_v3/{train.csv,val.csv,test.csv,test_adversarial.csv}

Rules:
 - 300 <= len(text) <= 4000 chars
 - normalized-dedup (lowercased, collapsed whitespace) across all sources
 - per-source cap: daigt 20k/class, raid 5k/class, hc3 5k/class, gpt_wiki 5k/class
 - balance to min(human,ai); target ~35k/class after merge
 - carve test_adversarial: 2k RAID rows (1k/class) never in train/val/test
 - stratified 80/10/10 on remaining by (source,label)
"""
import re
from pathlib import Path
import pandas as pd
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "processed" / "essay_v3"
OUT.mkdir(parents=True, exist_ok=True)

MIN_CHARS, MAX_CHARS = 300, 4000
SEED = 42
CAPS = {"daigt": 20000, "raid": 5000, "hc3": 5000, "gpt_wiki_intro": 5000}


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s.strip().lower())


def load(name: str) -> pd.DataFrame:
    path = RAW / f"{name}.csv"
    if not path.exists():
        print(f"  [skip] {path} missing")
        return pd.DataFrame(columns=["text", "label", "source"])
    df = pd.read_csv(path)
    if "source" not in df.columns:
        df["source"] = name
    df = df[["text", "label", "source"]].dropna()
    df["text"] = df["text"].astype(str).str.strip()
    df = df[df["text"].str.len().between(MIN_CHARS, MAX_CHARS)]
    # Force source to canonical name for raw sources that may have fallback labels
    df["source"] = name
    return df


frames = []
for name, cap in CAPS.items():
    df = load(name)
    if df.empty:
        continue
    df = df.groupby("label", group_keys=False).apply(
        lambda g: g.sample(n=min(len(g), cap), random_state=SEED)
    ).reset_index(drop=True)
    print(f"  {name}: {len(df)} rows, classes={df['label'].value_counts().to_dict()}")
    frames.append(df)

if not frames:
    raise SystemExit("No raw datasets loaded. Run download_* scripts first.")

df = pd.concat(frames, ignore_index=True)
df["_key"] = df["text"].map(norm)
df = df.drop_duplicates(subset=["_key"]).drop(columns=["_key"])

# Carve adversarial holdout first (RAID only, balanced 1k/class) by content key
raid = df[df["source"] == "raid"]
if len(raid) >= 2000 and raid["label"].nunique() == 2:
    adv = raid.groupby("label", group_keys=False).apply(
        lambda g: g.sample(n=min(1000, len(g)), random_state=SEED)
    ).reset_index(drop=True)
    adv_keys = set(adv["text"].map(norm))
    df = df[~df["text"].map(norm).isin(adv_keys)]
else:
    adv = pd.DataFrame(columns=df.columns)
    print("  [warn] not enough RAID for adversarial holdout")

# Balance remaining classes
min_count = df["label"].value_counts().min()
min_count = min(min_count, 35000)
df = df.groupby("label", group_keys=False).apply(
    lambda g: g.sample(n=min_count, random_state=SEED)
).reset_index(drop=True)

print(f"\nFinal balanced: {len(df)}")
print(df.groupby(["source", "label"]).size().to_string())

# Stratified 80/10/10
strat = df["source"] + "_" + df["label"].astype(str)
train, tmp = train_test_split(df, test_size=0.2, stratify=strat, random_state=SEED)
strat_tmp = tmp["source"] + "_" + tmp["label"].astype(str)
val, test = train_test_split(tmp, test_size=0.5, stratify=strat_tmp, random_state=SEED)

train.to_csv(OUT / "train.csv", index=False)
val.to_csv(OUT / "val.csv", index=False)
test.to_csv(OUT / "test.csv", index=False)
adv.to_csv(OUT / "test_adversarial.csv", index=False)

print(f"\ntrain={len(train)} val={len(val)} test={len(test)} adv={len(adv)}")
print(f"saved -> {OUT}")
