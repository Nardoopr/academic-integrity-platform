"""
Калибровка ансамбля essay-детекции: BERT (стиль) + GPT-2 perplexity-канал.

Perplexity-канал = Fast-DetectGPT-style discrepancy (Bao et al., 2024):
    d = (sum(log p(x_t)) - sum(E[log p])) / sqrt(sum(Var[log p]))
где статистики берутся из распределения самой LM. У сгенерированного текста
токены «слишком вероятны» под LM -> d высокий; у человеческого d ниже.
Сигнал ортогонален стилевому классификатору.

Признаки канала: d_norm = d / sqrt(T) (длино-инвариантная discrepancy) и
log_ppl (перплексия на токен). На int8-модели log_ppl — сильнейший одиночный
признак (AUC ~0.97 на val-подвыборке), d_norm добавляет робастность.

Обучаем два калибратора (логистическая регрессия):
  1. ppl_channel: P(ai | d_norm, log_ppl)                — отображение/фолбэк
  2. ensemble:    P(ai | logit(p_bert), d_norm, log_ppl) — итоговый скор

Выход: src/main/resources/models/essay_ensemble.json (+ метрики в stdout)

Запуск (данные лежат в основном репо):
  .venv/Scripts/python.exe ml/train/calibrate_essay_ensemble.py \
      --data D:/github/academic-integrity-platform/ml/data/processed/essay_v3
"""
import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score, precision_score, recall_score, roc_auc_score
from transformers import AutoTokenizer

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

MODELS = ROOT.parent / "src" / "main" / "resources" / "models"
OUT_JSON = MODELS / "essay_ensemble.json"

SEED = 42
N_VAL_PER_CLASS = 300
N_TEST_PER_CLASS = 250
N_ADV_PER_CLASS = 200

BERT_WINDOW, BERT_STRIDE = 384, 320
PPL_WINDOW, PPL_MAX_WINDOWS = 1024, 4
EPS = 1e-6

# ---------------------------------------------------------------- BERT channel
bert_tok = AutoTokenizer.from_pretrained(str(MODELS / "essay_tokenizer"))
bert_sess = ort.InferenceSession(str(MODELS / "essay_model.onnx"),
                                 providers=["CPUExecutionProvider"])


def softmax(x):
    e = np.exp(x - x.max())
    return e / e.sum()


def bert_score(text: str) -> float:
    """Реплика Java-инференса: chunk window=384 stride=320, 0.6*trimmed_mean+0.4*max."""
    ids_all = bert_tok(text, add_special_tokens=False)["input_ids"]
    cls, sep = bert_tok.cls_token_id, bert_tok.sep_token_id
    scores = []
    i = 0
    while i < len(ids_all):
        window = ids_all[i: i + BERT_WINDOW - 2]
        ids = np.array([[cls] + window + [sep]], dtype=np.int64)
        attn = np.ones_like(ids)
        logits = bert_sess.run(None, {"input_ids": ids, "attention_mask": attn})[0][0]
        scores.append(float(softmax(logits)[1]))
        if i + BERT_WINDOW - 2 >= len(ids_all):
            break
        i += BERT_STRIDE
    if not scores:
        return 0.0
    s = np.sort(np.array(scores))
    trim = int(len(s) * 0.1)
    trimmed = s[trim: len(s) - trim] if len(s) > 2 else s
    return float(0.6 * trimmed.mean() + 0.4 * s.max())


# ---------------------------------------------------------- perplexity channel
gpt2_tok = AutoTokenizer.from_pretrained(str(MODELS / "gpt2_tokenizer"))
gpt2_sess = ort.InferenceSession(str(MODELS / "gpt2_lm.onnx"),
                                 providers=["CPUExecutionProvider"])
GPT2_INPUTS = {i.name for i in gpt2_sess.get_inputs()}


def fastdetect_stats(text: str):
    """Возвращает (d, log_ppl, n_tokens) или None если текст слишком короткий."""
    ids_all = gpt2_tok(text)["input_ids"]
    if len(ids_all) < 16:
        return None
    sum_actual = sum_mu = sum_var = 0.0
    n_positions = 0
    for w in range(PPL_MAX_WINDOWS):
        chunk = ids_all[w * PPL_WINDOW: (w + 1) * PPL_WINDOW]
        if len(chunk) < 2:
            break
        ids = np.array([chunk], dtype=np.int64)
        feed = {"input_ids": ids}
        if "attention_mask" in GPT2_INPUTS:
            feed["attention_mask"] = np.ones_like(ids)
        if "position_ids" in GPT2_INPUTS:
            feed["position_ids"] = np.arange(len(chunk), dtype=np.int64)[None, :]
        logits = gpt2_sess.run(None, feed)[0][0].astype(np.float64)  # [T, V]

        # lp[t] — распределение токена t+1; последняя строка не используется
        lp = logits - np.logaddexp.reduce(logits, axis=-1, keepdims=True)
        p = np.exp(lp)
        mu = (p * lp).sum(-1)          # E[log p] по строке
        var = (p * lp * lp).sum(-1) - mu ** 2
        t_idx = np.arange(len(chunk) - 1)
        actual = lp[t_idx, np.asarray(chunk[1:])]

        sum_actual += float(actual.sum())
        sum_mu += float(mu[:-1].sum())
        sum_var += float(var[:-1].sum())
        n_positions += len(chunk) - 1
    if n_positions == 0 or sum_var <= 0:
        return None
    d = (sum_actual - sum_mu) / np.sqrt(sum_var)
    log_ppl = -sum_actual / n_positions
    return float(d), float(log_ppl), n_positions


# ------------------------------------------------------------------- pipeline
def featurize(df: pd.DataFrame, tag: str):
    rows = []
    t0 = time.time()
    for k, (_, r) in enumerate(df.iterrows()):
        stats = fastdetect_stats(r["text"])
        if stats is None:
            continue
        d, log_ppl, n_tok = stats
        rows.append({
            "label": int(r["label"]),
            "p_bert": bert_score(r["text"]),
            "d": d,
            "d_norm": d / np.sqrt(n_tok),
            "log_ppl": log_ppl,
            "n_tok": n_tok,
        })
        if (k + 1) % 100 == 0:
            dt = time.time() - t0
            print(f"  [{tag}] {k + 1}/{len(df)} ({dt / (k + 1):.2f}s/text)", flush=True)
    return pd.DataFrame(rows)


def sample_balanced(df: pd.DataFrame, per_class: int) -> pd.DataFrame:
    return (df.groupby("label", group_keys=False)
            .apply(lambda g: g.sample(n=min(per_class, len(g)), random_state=SEED))
            .reset_index(drop=True))


def logit(p):
    p = np.clip(p, EPS, 1 - EPS)
    return np.log(p / (1 - p))


def evaluate(name: str, y, p):
    pred = (p >= 0.5).astype(int)
    print(f"  {name:<22} AUC={roc_auc_score(y, p):.4f} F1@0.5={f1_score(y, pred):.4f} "
          f"P={precision_score(y, pred):.4f} R={recall_score(y, pred):.4f}")
    return {
        "auc": round(float(roc_auc_score(y, p)), 4),
        "f1_at_0.5": round(float(f1_score(y, pred)), 4),
        "precision": round(float(precision_score(y, pred)), 4),
        "recall": round(float(recall_score(y, pred)), 4),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default=str(ROOT / "data" / "processed" / "essay_v3"))
    args = ap.parse_args()
    data = Path(args.data)

    val = sample_balanced(pd.read_csv(data / "val.csv"), N_VAL_PER_CLASS)
    test = sample_balanced(pd.read_csv(data / "test.csv"), N_TEST_PER_CLASS)
    adv_path = data / "test_adversarial.csv"
    adv = sample_balanced(pd.read_csv(adv_path), N_ADV_PER_CLASS) if adv_path.exists() else None

    print(f"val={len(val)} test={len(test)} adv={len(adv) if adv is not None else 0}")
    print("Featurizing (BERT chunked + GPT-2 fast-detect)...")
    fv = featurize(val, "val")
    ft = featurize(test, "test")
    fa = featurize(adv, "adv") if adv is not None else None

    # --- калибраторы на val ---
    y = fv["label"].values
    PPL_FEATS = ["d_norm", "log_ppl"]
    lr_ppl = LogisticRegression().fit(fv[PPL_FEATS].values, y)
    Xv = np.column_stack([logit(fv["p_bert"].values), fv[PPL_FEATS].values])
    lr_ens = LogisticRegression().fit(Xv, y)

    coef = {
        "ppl_channel": {
            "w0": float(lr_ppl.intercept_[0]),
            "w_dnorm": float(lr_ppl.coef_[0][0]),
            "w_logppl": float(lr_ppl.coef_[0][1]),
        },
        "ensemble": {
            "w0": float(lr_ens.intercept_[0]),
            "w_bert_logit": float(lr_ens.coef_[0][0]),
            "w_dnorm": float(lr_ens.coef_[0][1]),
            "w_logppl": float(lr_ens.coef_[0][2]),
        },
    }
    print(f"\ncoefficients: {json.dumps(coef, indent=2)}")

    # --- метрики ---
    def ens_prob(f):
        X = np.column_stack([logit(f["p_bert"].values), f[PPL_FEATS].values])
        return lr_ens.predict_proba(X)[:, 1]

    def ppl_prob(f):
        return lr_ppl.predict_proba(f[PPL_FEATS].values)[:, 1]

    metrics = {}
    for tag, f in [("val", fv), ("test", ft)] + ([("adversarial", fa)] if fa is not None else []):
        print(f"\n[{tag}] n={len(f)}")
        for feat in ("d", "d_norm", "log_ppl"):
            sign = -1.0 if feat == "log_ppl" else 1.0
            print(f"    AUC[{feat}] = {roc_auc_score(f['label'], sign * f[feat]):.4f}")
        metrics[tag] = {
            "bert_only": evaluate("bert_only", f["label"], f["p_bert"].values),
            "ppl_only": evaluate("ppl_only (fast-detect)", f["label"], ppl_prob(f)),
            "ensemble": evaluate("ensemble", f["label"], ens_prob(f)),
        }

    # --- рукописные сэмплы из acceptance-гейта ---
    from diagnose_essay_v4 import (GPT_STUDENT, GPT_HUMANIZED, HUMAN_STUDENT,
                                   GPT_PARAPHRASED, GPT_LONG)
    print("\nAcceptance samples (bert / d / p_ppl / p_ensemble):")
    samples = {}
    for name, text in [("GPT_STUDENT", GPT_STUDENT), ("GPT_HUMANIZED", GPT_HUMANIZED),
                       ("HUMAN_STUDENT", HUMAN_STUDENT), ("GPT_PARAPHRASED", GPT_PARAPHRASED),
                       ("GPT_LONG", GPT_LONG)]:
        pb = bert_score(text)
        st = fastdetect_stats(text)
        if st:
            d, log_ppl, n_tok = st
            d_norm = d / np.sqrt(n_tok)
            pp = float(lr_ppl.predict_proba([[d_norm, log_ppl]])[0, 1])
            pe = float(lr_ens.predict_proba([[logit(np.array([pb]))[0], d_norm, log_ppl]])[0, 1])
        else:
            d_norm = log_ppl = pp = float("nan")
            pe = pb
        print(f"  {name:<16} bert={pb:.3f} d_norm={d_norm:+.3f} log_ppl={log_ppl:.3f} "
              f"p_ppl={pp:.3f} p_ens={pe:.3f}")
        samples[name] = {"bert": round(pb, 3), "d_norm": round(d_norm, 3),
                         "log_ppl": round(log_ppl, 3), "p_ppl": round(pp, 3),
                         "p_ens": round(pe, 3)}

    payload = {
        "version": 1,
        "lm": "gpt2-124M-int8",
        "method": "fast-detectgpt analytic discrepancy + logistic calibration",
        "calibrated_on": f"essay_v3 val subsample ({len(fv)} rows, seed {SEED})",
        **coef,
        "metrics": metrics,
        "acceptance_samples": samples,
    }
    OUT_JSON.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\n[OK] {OUT_JSON}")


if __name__ == "__main__":
    main()
