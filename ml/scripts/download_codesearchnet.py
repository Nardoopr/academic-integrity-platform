"""
Скачать human Python-код из CodeSearchNet (Python split).
Берём N функций с непустыми docstring — docstring нам нужен как промпт для
генерации AI-версий (generate_ai_code.py).

В datasets 4.x script-based датасеты отключены, поэтому тянем parquet-файл
напрямую через huggingface_hub.
"""
from pathlib import Path

import pandas as pd
from huggingface_hub import hf_hub_download

OUT_DIR = Path(__file__).resolve().parents[1] / "data" / "raw"
OUT_DIR.mkdir(parents=True, exist_ok=True)

N_SAMPLES = 5000

print("Скачиваю python/train-00000-of-00001.parquet из code-search-net/code_search_net...")
path = hf_hub_download(
    repo_id="code-search-net/code_search_net",
    filename="python/train-00000-of-00001.parquet",
    repo_type="dataset",
)
df = pd.read_parquet(path)
print(f"Всего строк в parquet: {len(df)}")
print(f"Колонки: {list(df.columns)}")

rows = []
for _, ex in df.iterrows():
    code = (ex.get("whole_func_string") or "").strip()
    docstring = (ex.get("func_documentation_string") or "").strip()
    if not code or not docstring:
        continue
    if len(code) < 100 or len(code) > 3000:
        continue
    if len(docstring) < 20 or len(docstring) > 800:
        continue
    rows.append({
        "code": code,
        "docstring": docstring,
        "label": 0,  # human
        "source": "code_search_net",
    })
    if len(rows) >= N_SAMPLES:
        break

out_df = pd.DataFrame(rows)
out = OUT_DIR / "code_human.csv"
out_df.to_csv(out, index=False)
print(f"Сохранено {len(out_df)} human-примеров в {out}")
