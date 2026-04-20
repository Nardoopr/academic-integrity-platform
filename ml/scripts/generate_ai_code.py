"""
Генерация AI-версий Python-кода через локальный Ollama.
Берёт docstring из code_human.csv и просит модель написать реализацию.
Результат идёт в класс 1 (AI) для обучения классификатора.

Требования:
    ollama serve
    ollama pull codellama        # или qwen2.5-coder / deepseek-coder

Запуск:
    python scripts/generate_ai_code.py --model codellama --limit 5000
"""
import argparse
import json
from pathlib import Path
import pandas as pd
import requests
from tqdm import tqdm

RAW = Path(__file__).resolve().parents[1] / "data" / "raw"
OLLAMA_URL = "http://localhost:11434/api/generate"

PROMPT_TEMPLATE = """Write a Python function that does the following:

{docstring}

Return only the function code, no explanations, no markdown fences."""


def generate_one(model: str, docstring: str, timeout: int) -> str | None:
    try:
        resp = requests.post(
            OLLAMA_URL,
            json={
                "model": model,
                "prompt": PROMPT_TEMPLATE.format(docstring=docstring),
                "stream": False,
                "options": {"temperature": 0.7, "num_predict": 256},
            },
            timeout=timeout,
        )
        resp.raise_for_status()
        text = resp.json().get("response", "").strip()
        # Уборка markdown если пролезло
        if text.startswith("```"):
            lines = text.split("\n")
            lines = [l for l in lines if not l.strip().startswith("```")]
            text = "\n".join(lines).strip()
        if len(text) < 50:
            return None
        return text
    except Exception as e:
        print(f"  ошибка: {e}")
        return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="llama3.2")
    ap.add_argument("--limit", type=int, default=600)
    ap.add_argument("--timeout", type=int, default=120)
    args = ap.parse_args()

    human_df = pd.read_csv(RAW / "code_human.csv")
    human_df = human_df.head(args.limit)
    print(f"Генерирую {len(human_df)} AI-образцов через модель {args.model}")

    out_path = RAW / "code_ai.csv"
    # resume — если файл уже частично есть, продолжаем
    done = set()
    if out_path.exists():
        existing = pd.read_csv(out_path)
        done = set(existing["docstring"].tolist())
        print(f"  найдено {len(done)} уже сгенерированных, пропускаю")

    rows = []
    for _, row in tqdm(human_df.iterrows(), total=len(human_df)):
        if row["docstring"] in done:
            continue
        code = generate_one(args.model, row["docstring"], args.timeout)
        if code:
            rows.append({
                "code": code,
                "docstring": row["docstring"],
                "label": 1,  # ai
                "source": f"ollama_{args.model}",
            })
        # Периодически сохраняем чтобы не потерять прогресс
        if len(rows) % 50 == 0 and rows:
            batch = pd.DataFrame(rows)
            if out_path.exists():
                batch.to_csv(out_path, mode="a", header=False, index=False)
            else:
                batch.to_csv(out_path, index=False)
            rows = []

    if rows:
        batch = pd.DataFrame(rows)
        if out_path.exists():
            batch.to_csv(out_path, mode="a", header=False, index=False)
        else:
            batch.to_csv(out_path, index=False)

    total = pd.read_csv(out_path)
    print(f"\n[OK] Всего AI-примеров в {out_path}: {len(total)}")


if __name__ == "__main__":
    main()
