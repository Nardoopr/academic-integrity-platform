"""Download the REAL RAID dataset (liamdugan/raid, ACL 2024) with adversarial
attacks for essay_v4 training.

Зачем: v3 использовал fallback (artem9k pile) без атак. Для v4 нужны:
  - AI-тексты с paraphrase/synonym/misspelling-атаками («хуманизированный» ИИ)
  - человеческие narrative-тексты (books/reddit) против false positives

Кэш HuggingFace направляется на диск с местом (по умолчанию D:/hf_cache,
~12GB). Выход: raid_v4.csv (text, label, source, attack, domain).

Запуск:
  python ml/scripts/download_raid_v4.py --out D:/github/academic-integrity-platform/ml/data/raw
"""
import argparse
import os
from pathlib import Path

DEFAULT_CACHE = "D:/hf_cache"

ap = argparse.ArgumentParser()
ap.add_argument("--out", default=str(Path(__file__).resolve().parents[1] / "data" / "raw"))
ap.add_argument("--cache", default=DEFAULT_CACHE)
args = ap.parse_args()

os.environ.setdefault("HF_HOME", args.cache)
os.environ.setdefault("HF_DATASETS_CACHE", str(Path(args.cache) / "datasets"))

import pandas as pd  # noqa: E402
from datasets import load_dataset  # noqa: E402

OUT = Path(args.out)
OUT.mkdir(parents=True, exist_ok=True)
DEST = OUT / "raid_v4.csv"

SEED = 42
MIN_CHARS, MAX_CHARS = 300, 4000

# Английские домены; poetry исключена (форматирование не похоже на эссе)
KEEP_DOMAINS = {"abstracts", "books", "news", "recipes", "reddit", "reviews", "wiki"}
# Текстовые атаки; unicode-трюки (homoglyph, zero_width_space) исключены —
# их должна снимать нормализация ввода на платформе, а не модель
KEEP_ATTACKS = {"none", "paraphrase", "synonym", "misspelling", "whitespace",
                "upper_lower", "article_deletion", "insert_paragraphs",
                "alternative_spelling"}

# Сэмплинг-план: (label, attack) -> cap
CAP_HUMAN_TOTAL = 18_000          # включая narrative (books/reddit)
CAP_AI_NONE = 10_000
CAP_AI_PER_ATTACK = 2_500         # x8 атак ≈ 20k «хуманизированного» ИИ

print(f"HF cache: {os.environ['HF_HOME']}")
print("Loading liamdugan/raid (train, ~12GB parquet — первый раз долго)...")
ds = load_dataset("liamdugan/raid", "raid", split="train")
print(f"  raw rows: {len(ds):,}")

drop = [c for c in ds.column_names if c not in {"generation", "model", "attack", "domain"}]
ds = ds.remove_columns(drop)


def keep(batch):
    out = []
    for text, attack, domain in zip(batch["generation"], batch["attack"], batch["domain"]):
        ok = (domain in KEEP_DOMAINS and attack in KEEP_ATTACKS
              and text is not None and MIN_CHARS <= len(text) <= MAX_CHARS)
        out.append(ok)
    return out


ds = ds.filter(keep, batched=True, batch_size=10_000)
print(f"  after filter: {len(ds):,}")

if len(ds) > 600_000:
    ds = ds.shuffle(seed=SEED).select(range(600_000))
    print(f"  downsampled to: {len(ds):,}")

df = ds.to_pandas()
df["label"] = (df["model"].astype(str).str.lower() != "human").astype(int)
df = df.rename(columns={"generation": "text"})
df["source"] = "raid_v4"
df = df[["text", "label", "source", "attack", "domain"]]

print("\nclass x attack (before sampling):")
print(df.groupby(["label", "attack"]).size().to_string())

frames = []
human = df[df.label == 0]
frames.append(
    human.groupby("domain", group_keys=False)
    .apply(lambda g: g.sample(n=min(len(g), CAP_HUMAN_TOTAL // max(1, human["domain"].nunique())),
                              random_state=SEED))
)
ai = df[df.label == 1]
for attack, grp in ai.groupby("attack"):
    cap = CAP_AI_NONE if attack == "none" else CAP_AI_PER_ATTACK
    frames.append(grp.sample(n=min(len(grp), cap), random_state=SEED))

out = pd.concat(frames, ignore_index=True).drop_duplicates(subset=["text"])
print(f"\nsampled: {len(out):,}  classes={out['label'].value_counts().to_dict()}")
print(out.groupby(["label", "attack"]).size().to_string())

out.to_csv(DEST, index=False)
print(f"\nsaved -> {DEST}")
