"""Build essay_v4 dataset: v3 recipe + real-RAID adversarial attacks + narrative human.

Цели v4 (закрыть слабости v3):
  - «хуманизированный»/атакованный ИИ (paraphrase, synonym, misspelling...) — FN
  - нарративная человеческая проза (books, reddit) — FP на живых текстах

Inputs (--raw): daigt.csv, hc3.csv, gpt_wiki_intro.csv, raid_v4.csv
Outputs (--out): train/val/test/test_adversarial (.csv)

Правила:
  - 300..4000 chars, normalized-dedup
  - caps/class: daigt 20k, hc3 5k, gpt_wiki 5k, raid_v4 15k
  - test_adversarial: 1000 атакованного ИИ + 1000 narrative human из raid_v4,
    никогда не попадают в train/val/test
  - АНТИ-УТЕЧКА: тексты из essay_v3 val/test исключаются из пула ЦЕЛИКОМ,
    чтобы честно сравнивать v4-модель с v3 на старых тестах
  - баланс к min(count, 32k)/class, stratified 80/10/10 по (source, label)
"""
import argparse
import re
from pathlib import Path

import pandas as pd
from sklearn.model_selection import train_test_split

SEED = 42
MIN_CHARS, MAX_CHARS = 300, 4000
CAPS = {"daigt": 20000, "hc3": 5000, "gpt_wiki_intro": 5000, "raid_v4": 15000}
BALANCE_CAP = 32000
ADV_PER_CLASS = 1000
NARRATIVE_DOMAINS = {"books", "reddit"}

ap = argparse.ArgumentParser()
ap.add_argument("--raw", default=str(Path(__file__).resolve().parents[1] / "data" / "raw"))
ap.add_argument("--out", default=str(Path(__file__).resolve().parents[1] / "data" / "processed" / "essay_v4"))
ap.add_argument("--v3", default=None, help="essay_v3 processed dir for leakage exclusion")
args = ap.parse_args()

RAW = Path(args.raw)
OUT = Path(args.out)
OUT.mkdir(parents=True, exist_ok=True)
V3 = Path(args.v3) if args.v3 else OUT.parent / "essay_v3"


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", str(s).strip().lower())


def load(name: str) -> pd.DataFrame:
    path = RAW / f"{name}.csv"
    if not path.exists():
        print(f"  [skip] {path} missing")
        return pd.DataFrame(columns=["text", "label", "source", "attack", "domain"])
    df = pd.read_csv(path)
    for col in ("attack", "domain"):
        if col not in df.columns:
            df[col] = "none" if col == "attack" else "unknown"
    df = df[["text", "label", "source", "attack", "domain"]].dropna(subset=["text", "label"])
    df["text"] = df["text"].astype(str).str.strip()
    df = df[df["text"].str.len().between(MIN_CHARS, MAX_CHARS)]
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
df = df.drop_duplicates(subset=["_key"])

# --- анти-утечка: убираем всё, что есть в v3 val/test ---
v3_keys = set()
for split in ("val.csv", "test.csv", "test_adversarial.csv"):
    p = V3 / split
    if p.exists():
        v3_keys.update(pd.read_csv(p)["text"].map(norm))
if v3_keys:
    before = len(df)
    df = df[~df["_key"].isin(v3_keys)]
    print(f"\n  v3-leakage excluded: {before - len(df)} rows (v3 val/test keys: {len(v3_keys)})")

# --- adversarial holdout из raid_v4 ---
raid = df[df["source"] == "raid_v4"]
adv_ai = raid[(raid.label == 1) & (raid.attack != "none")]
adv_hum = raid[(raid.label == 0) & (raid.domain.isin(NARRATIVE_DOMAINS))]
adv = pd.concat([
    adv_ai.sample(n=min(ADV_PER_CLASS, len(adv_ai)), random_state=SEED),
    adv_hum.sample(n=min(ADV_PER_CLASS, len(adv_hum)), random_state=SEED),
], ignore_index=True)
adv_keys = set(adv["_key"])
df = df[~df["_key"].isin(adv_keys)]
print(f"  adversarial holdout: {len(adv)} rows "
      f"(attacked AI {len(adv[adv.label == 1])}, narrative human {len(adv[adv.label == 0])})")

# --- баланс и split ---
min_count = min(df["label"].value_counts().min(), BALANCE_CAP)
df = df.groupby("label", group_keys=False).apply(
    lambda g: g.sample(n=min_count, random_state=SEED)
).reset_index(drop=True)

print(f"\nFinal balanced: {len(df)}")
print(df.groupby(["source", "label"]).size().to_string())
ai_attacked = df[(df.label == 1) & (df.attack != "none")]
print(f"attacked AI in train pool: {len(ai_attacked)} ({len(ai_attacked) / max(1, (df.label == 1).sum()):.1%} of AI class)")

strat = df["source"] + "_" + df["label"].astype(str)
train, tmp = train_test_split(df, test_size=0.2, stratify=strat, random_state=SEED)
strat_tmp = tmp["source"] + "_" + tmp["label"].astype(str)
val, test = train_test_split(tmp, test_size=0.5, stratify=strat_tmp, random_state=SEED)

cols = ["text", "label", "source", "attack", "domain"]
train[cols].to_csv(OUT / "train.csv", index=False)
val[cols].to_csv(OUT / "val.csv", index=False)
test[cols].to_csv(OUT / "test.csv", index=False)
adv[cols].to_csv(OUT / "test_adversarial.csv", index=False)

print(f"\ntrain={len(train)} val={len(val)} test={len(test)} adv={len(adv)}")
print(f"saved -> {OUT}")
