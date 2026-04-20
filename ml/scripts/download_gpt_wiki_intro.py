"""
Скачать GPT-wiki-intro — пары (human Wikipedia intro / GPT-3 generated intro).
Источник: https://huggingface.co/datasets/aadityaubhat/GPT-wiki-intro

Формат: wiki_intro (human) + generated_intro (AI) на одну и ту же тему.
Это эссе-подобный текст — покрывает домен, который HC3 не покрывает.
"""
from pathlib import Path
import pandas as pd
from datasets import load_dataset

OUT_DIR = Path(__file__).resolve().parents[1] / "data" / "raw"
OUT_DIR.mkdir(parents=True, exist_ok=True)

REPO = "aadityaubhat/GPT-wiki-intro"
MAX_PER_CLASS = 15000  # ограничение — датасет 150k, нам хватит 15k/класс

print(f"Скачиваю {REPO}...")
ds = load_dataset(REPO, split="train")
print(f"Всего: {len(ds)}")

rows = []
for i, ex in enumerate(ds):
    if i >= MAX_PER_CLASS:
        break
    h = (ex.get("wiki_intro") or "").strip()
    a = (ex.get("generated_intro") or "").strip()
    if h:
        rows.append({"text": h, "label": 0, "source": "gpt_wiki_intro"})
    if a:
        rows.append({"text": a, "label": 1, "source": "gpt_wiki_intro"})

df = pd.DataFrame(rows)
out = OUT_DIR / "gpt_wiki_intro.csv"
df.to_csv(out, index=False)
print(f"\nSaved {len(df)} rows to {out}")
print(f"  human: {(df['label']==0).sum()}   ai: {(df['label']==1).sum()}")
