"""Download adversarial AI-text data for the RAID slot.

Primary dataset: liamdugan/raid (Dugan et al., ACL 2024)
  - Requires ~12 GB disk space; skipped automatically if space is insufficient.

Fallback dataset: artem9k/ai-text-detection-pile
  - Columns: text, source
  - Mapping: source == "human" -> label 0, else label 1
  - Capped at 20 000 samples per class (random_state=42)

Output: ml/data/raw/raid.csv  (columns: text, label, source)
"""
from pathlib import Path
import shutil
import pandas as pd
from datasets import load_dataset

OUT = Path(__file__).resolve().parents[1] / "data" / "raw"
OUT.mkdir(parents=True, exist_ok=True)
DEST = OUT / "raid.csv"

# ── helper: check free disk space ────────────────────────────────────────────
def _free_gb(path: Path) -> float:
    usage = shutil.disk_usage(path)
    return usage.free / (1024 ** 3)

# ── attempt primary (liamdugan/raid) ─────────────────────────────────────────
PRIMARY_OK = False
MIN_FREE_GB = 13.0          # RAID parquet is ~11.8 GB compressed

if _free_gb(Path.home()) >= MIN_FREE_GB:
    print(f"Loading liamdugan/raid  (free disk: {_free_gb(Path.home()):.1f} GB) ...")
    try:
        ds = load_dataset("liamdugan/raid", "raid", split="train")
        df = ds.to_pandas()

        keep_domains = {"abstracts", "books", "news", "reviews", "recipes", "reddit"}
        attack_col = "attack" if "attack" in df.columns else None
        domain_col = "domain" if "domain" in df.columns else None

        if domain_col:
            df = df[df[domain_col].isin(keep_domains)]
        if attack_col:
            df = df[df[attack_col].isin(
                {"none", "paraphrase", "synonym", "homoglyph", "insert_paragraphs"}
            )]

        if "model" in df.columns:
            df["label"] = (df["model"].astype(str).str.lower() != "human").astype(int)
        elif "label" not in df.columns:
            raise SystemExit("Cannot infer label column from RAID schema")

        df["source"] = "raid"
        PRIMARY_OK = True
    except Exception as e:
        print(f"Primary RAID load failed: {e}")
else:
    print(
        f"Skipping liamdugan/raid — only {_free_gb(Path.home()):.1f} GB free "
        f"(need >= {MIN_FREE_GB} GB). Using fallback."
    )

# ── fallback: artem9k/ai-text-detection-pile ─────────────────────────────────
if not PRIMARY_OK:
    print("Loading artem9k/ai-text-detection-pile ...")
    ds = load_dataset("artem9k/ai-text-detection-pile", split="train")
    df = ds.to_pandas()

    if "source" not in df.columns:
        raise SystemExit("Unexpected schema in ai-text-detection-pile")

    df["label"] = (df["source"].astype(str).str.lower() != "human").astype(int)
    df["source"] = "ai-text-detection-pile"

# ── shared post-processing ────────────────────────────────────────────────────
df = df[["text", "label", "source"]].dropna()
df["text"] = df["text"].astype(str).str.strip()
df = df[df["text"].str.len() > 0]

df = (
    df.groupby("label", group_keys=False)
    .apply(lambda g: g.sample(n=min(len(g), 20_000), random_state=42))
    .reset_index(drop=True)
)

print(f"rows={len(df)}  class_counts={df['label'].value_counts().to_dict()}")
df.to_csv(DEST, index=False)
print(f"saved -> {DEST}")
