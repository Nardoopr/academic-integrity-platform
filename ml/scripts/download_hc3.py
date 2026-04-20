"""
Скачать HC3 (Human ChatGPT Comparison Corpus) — ~24k пар human/ChatGPT на английском.
Источник: https://huggingface.co/datasets/Hello-SimpleAI/HC3

В datasets 4.x script-based датасеты отключены, поэтому тянем JSONL-файлы
напрямую через huggingface_hub и парсим их руками.
"""
import json
from pathlib import Path

import pandas as pd
from huggingface_hub import hf_hub_download

OUT_DIR = Path(__file__).resolve().parents[1] / "data" / "raw"
OUT_DIR.mkdir(parents=True, exist_ok=True)

REPO_ID = "Hello-SimpleAI/HC3"
# Сплиты HC3 в папке /all — объединяем все домены
SPLITS = ["finance", "medicine", "open_qa", "wiki_csai", "reddit_eli5"]

rows = []
for split in SPLITS:
    filename = f"{split}.jsonl"
    print(f"Скачиваю {filename}...")
    path = hf_hub_download(repo_id=REPO_ID, filename=filename, repo_type="dataset")
    with open(path, encoding="utf-8") as f:
        for line in f:
            ex = json.loads(line)
            for human_ans in ex.get("human_answers", []) or []:
                if human_ans and human_ans.strip():
                    rows.append({"text": human_ans.strip(), "label": 0, "source": f"HC3/{split}"})
            for ai_ans in ex.get("chatgpt_answers", []) or []:
                if ai_ans and ai_ans.strip():
                    rows.append({"text": ai_ans.strip(), "label": 1, "source": f"HC3/{split}"})

df = pd.DataFrame(rows)
out = OUT_DIR / "hc3.csv"
df.to_csv(out, index=False)
print(f"\nСохранено {len(df)} примеров → {out}")
print(f"  human (label=0): {(df['label'] == 0).sum()}")
print(f"  ai    (label=1): {(df['label'] == 1).sum()}")
