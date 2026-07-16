"""
Калибровка канала авторства (стилометрия, Burrows' Delta).

Идея: у каждого автора стабильный «отпечаток» — частоты функциональных слов
(the, of, and...), не зависящие от темы. Delta(a,b) = средний |z_a - z_b| по
этим частотам: маленькая — тексты похожи на одного автора, большая — на разных.
Это ответ на кейс «способный студент пишет формально»: сравниваем не с
«ИИ вообще», а с ЕГО СОБСТВЕННЫМИ прошлыми работами.

Артефакты калибровки:
  1. Список функциональных слов = топ-N слов человеческих эссе (essay_v4)
  2. Нормы mu/sigma частот — по тем же человеческим эссе (домен = эссе)
  3. P(same author | delta) — логистическая регрессия на парах из
     blog authorship corpus (авторы размечены; same-author vs diff-author)

Выход: src/main/resources/models/authorship_calibration.json
Запуск:
  python ml/train/calibrate_authorship.py --data .../essay_v4 [--cache D:/hf_cache]
"""
import argparse
import json
import os
import re
from collections import Counter
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT.parent / "src" / "main" / "resources" / "models"
OUT_JSON = MODELS / "authorship_calibration.json"

SEED = 42
N_FUNCTION_WORDS = 150    # классический диапазон Burrows (150 MFW)
MIN_TOKENS = 150          # короче — статистика частот шумная, канал молчит
BLOG_MIN_CHARS = 120      # мелкие посты склеиваем в блоки эссе-длины
BLOCK_TOKENS = 350        # ~длина реального эссе — калибруем на том, что в проде
AUTHORS = 400             # авторов для пар
POSTS_PER_AUTHOR = 4      # 3 «прошлые работы» + 1 «новая» (в блоках)

ap = argparse.ArgumentParser()
ap.add_argument("--data", default=str(ROOT / "data" / "processed" / "essay_v4"))
ap.add_argument("--cache", default="D:/hf_cache")
args = ap.parse_args()

os.environ.setdefault("HF_HOME", args.cache)
os.environ.setdefault("HF_DATASETS_CACHE", str(Path(args.cache) / "datasets"))

import pandas as pd  # noqa: E402
from sklearn.linear_model import LogisticRegression  # noqa: E402
from sklearn.metrics import roc_auc_score  # noqa: E402

WORD_RE = re.compile(r"\b\w+\b")


def tokens(text: str) -> list[str]:
    return WORD_RE.findall(text.lower())


# ---------- 1-2. Функциональные слова + нормы из человеческих эссе ----------
print("Function words + norms from essay_v4 human texts...")
human = pd.read_csv(Path(args.data) / "train.csv")
human = human[human.label == 0]["text"].astype(str)

counter = Counter()
for t in human:
    counter.update(tokens(t))
FUNCTION_WORDS = [w for w, _ in counter.most_common(N_FUNCTION_WORDS)]


def rel_freqs(text: str) -> np.ndarray | None:
    tok = tokens(text)
    if len(tok) < MIN_TOKENS:
        return None
    c = Counter(tok)
    n = len(tok)
    return np.array([c.get(w, 0) / n for w in FUNCTION_WORDS])


freq_rows = [f for f in (rel_freqs(t) for t in human) if f is not None]
F = np.vstack(freq_rows)
MU = F.mean(axis=0)
SIGMA = F.std(axis=0)
SIGMA[SIGMA == 0] = 1e-9
print(f"  norms from {len(F)} essays; top words: {FUNCTION_WORDS[:8]}...")


def zvec(text: str) -> np.ndarray | None:
    f = rel_freqs(text)
    return None if f is None else (f - MU) / SIGMA


def delta(z1: np.ndarray, z2: np.ndarray) -> float:
    return float(np.mean(np.abs(z1 - z2)))


# ---------- 3. Пары same/diff author из blog corpus ----------
# HF-датасет в legacy-формате «со скриптом» (новый datasets его не грузит),
# поэтому берём сырой data/blogs.zip и парсим XML-файлы сами (1 файл = 1 автор)
print("Loading blog corpus (raw zip)...")
import zipfile  # noqa: E402
from huggingface_hub import hf_hub_download  # noqa: E402

zip_path = hf_hub_download("barilan/blog_authorship_corpus", "data/blogs.zip",
                           repo_type="dataset")
POST_RE = re.compile(r"<post>(.*?)</post>", re.DOTALL)

rng = np.random.RandomState(SEED)
author_z = {}
with zipfile.ZipFile(zip_path) as zf:
    names = [n for n in zf.namelist() if n.endswith(".xml")]
    rng.shuffle(names)
    for name in names:
        if len(author_z) >= AUTHORS:
            break
        try:
            raw = zf.read(name).decode("utf-8", errors="ignore")
        except Exception:
            continue
        # склеиваем посты автора в блоки ~BLOCK_TOKENS токенов (длина эссе)
        zs, buf, buf_tokens = [], [], 0
        for m in POST_RE.finditer(raw):
            post = m.group(1).strip()
            if len(post) < BLOG_MIN_CHARS:
                continue
            buf.append(post)
            buf_tokens += len(tokens(post))
            if buf_tokens >= BLOCK_TOKENS:
                z = zvec("\n".join(buf))
                if z is not None:
                    zs.append(z)
                buf, buf_tokens = [], 0
            if len(zs) == POSTS_PER_AUTHOR:
                break
        if len(zs) == POSTS_PER_AUTHOR:
            author_z[name] = zs
authors = list(author_z)
print(f"  authors with {POSTS_PER_AUTHOR} usable posts: {len(authors)}")

# median delta новой работы к 3 прошлым — ровно как будет в проде
same, diff = [], []
for a in authors:
    zs = author_z[a]
    new, prior = zs[0], zs[1:]
    same.append(np.median([delta(new, p) for p in prior]))
    b = authors[rng.randint(len(authors))]
    while b == a:
        b = authors[rng.randint(len(authors))]
    diff.append(np.median([delta(zs[0], p) for p in author_z[b][1:]]))

same, diff = np.array(same), np.array(diff)
X = np.concatenate([same, diff]).reshape(-1, 1)
y = np.concatenate([np.ones_like(same), np.zeros_like(diff)])  # 1 = same author
lr = LogisticRegression().fit(X, y)
auc = roc_auc_score(y, lr.predict_proba(X)[:, 1])
print(f"  delta same: mean={same.mean():.3f} p90={np.percentile(same, 90):.3f}")
print(f"  delta diff: mean={diff.mean():.3f} p10={np.percentile(diff, 10):.3f}")
print(f"  AUC(same-vs-diff)={auc:.4f}, w0={lr.intercept_[0]:.4f}, w_delta={lr.coef_[0][0]:.4f}")

payload = {
    "version": 1,
    "method": "burrows-delta over function words; P(same author | median delta)",
    "norms_from": "essay_v4 human train",
    "pairs_from": f"blog_authorship_corpus ({len(authors)} authors x {POSTS_PER_AUTHOR} posts)",
    "min_tokens": MIN_TOKENS,
    "function_words": FUNCTION_WORDS,
    "mu": [round(float(x), 8) for x in MU],
    "sigma": [round(float(x), 8) for x in SIGMA],
    "same_author": {"w0": float(lr.intercept_[0]), "w_delta": float(lr.coef_[0][0])},
    "metrics": {"auc_same_vs_diff": round(float(auc), 4),
                "delta_same_mean": round(float(same.mean()), 4),
                "delta_diff_mean": round(float(diff.mean()), 4)},
}
OUT_JSON.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
print(f"\n[OK] {OUT_JSON}")

# Паритет-фикстура для Java-теста
fix_a = "The results of the study indicate that social media usage among teenagers has increased dramatically over the past decade, and it is clear that this trend will continue in the future. " * 6
fix_b = "Honestly I just think we spend way too much time online these days, you know? Like my little brother is glued to his phone all day and it kind of worries me a lot. " * 6
za, zb = zvec(fix_a), zvec(fix_b)
print(f"fixture delta(a,b) = {delta(za, zb):.6f}")
p_same = lr.predict_proba([[delta(za, zb)]])[0, 1]
print(f"fixture p_same = {p_same:.6f}")
