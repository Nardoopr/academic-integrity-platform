"""
Large-scale correctness benchmark for the AI-text and AI-code detectors.

The point: measure how *right* the detector is on a big, realistic split, with
the focus on the costliest error — flagging a human as AI (false positives).

Two modes:
  --synthetic : self-contained DEMO. Fabricates a labeled set with PLAUSIBLE but
                FAKE scores so you can see the report format and what to look for.
                These are NOT your model's real numbers. Runs anywhere (stdlib).
  (default)   : REAL eval. Reads ml/data/processed/<task>/test.csv (or --csv),
                samples the requested split, scores each item with the ONNX model
                (same chunk-and-aggregate inference as the app), and reports.
                Needs the trained model + data and `pip install -r ml/requirements.txt`.

Outputs: console + ml/eval/results/benchmark_<task>.md and .json

Examples:
  python ml/eval/benchmark.py --task essay --synthetic --n-ai 2000 --n-human 3000
  python ml/eval/benchmark.py --task code  --synthetic --n-ai 2000 --n-human 3000
  python ml/eval/benchmark.py --task essay --n-ai 2000 --n-human 3000 --max-fpr 0.02
"""
import argparse
import json
import random
import sys
from pathlib import Path

try:  # Windows консоль может быть cp1251 — выводим UTF-8
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

ROOT = Path(__file__).resolve().parent.parent.parent
RESULTS = ROOT / "ml/eval/results"
THRESHOLDS = [round(0.30 + 0.05 * i, 2) for i in range(14)]  # 0.30 .. 0.95

# ── Synthetic score distributions (ILLUSTRATIVE — not the real model) ──────────
# Modeled to resemble a strong essay detector and a weaker code baseline, each
# with a human sub-population that the detector tends to over-score (the FP risk).
SYNTH = {
    "essay": {
        "ai":    [("daigt", 0.92, 0.10), ("gpt_wiki", 0.86, 0.13), ("raid_humanized", 0.55, 0.22)],
        "human": [("student_forum", 0.10, 0.11), ("reddit_narrative", 0.13, 0.13), ("creative_casual", 0.58, 0.20)],
        "ai_w":    [0.45, 0.35, 0.20],   # raid_humanized is the adversarial slice
        "human_w": [0.55, 0.37, 0.08],   # creative_casual ~8% drives false positives
    },
    "code": {
        "ai":    [("qwen_coder", 0.74, 0.18), ("gpt_code", 0.70, 0.20)],
        "human": [("github_human", 0.28, 0.20), ("competitive_clean", 0.63, 0.18)],
        "ai_w":    [0.6, 0.4],
        "human_w": [0.80, 0.20],         # clean competitive code ~20% looks AI-ish
    },
}


def clamp(x, lo=0.001, hi=0.999):
    return max(lo, min(hi, x))


def synthesize(task, n_ai, n_human, seed):
    rnd = random.Random(seed)
    cfg = SYNTH[task]
    items = []
    cid = 0

    def emit(label, sources, weights, n):
        nonlocal cid
        for _ in range(n):
            src, mu, sigma = rnd.choices(sources, weights=weights, k=1)[0]
            items.append({"id": cid, "label": label, "source": src,
                          "score": clamp(rnd.gauss(mu, sigma))})
            cid += 1

    emit(1, cfg["ai"], cfg["ai_w"], n_ai)
    emit(0, cfg["human"], cfg["human_w"], n_human)
    rnd.shuffle(items)
    return items


# ── Real scoring (lazy imports; needs model + deps) ───────────────────────────
def load_real(task, csv_path, n_ai, n_human, seed):
    import csv as _csv
    path = Path(csv_path) if csv_path else ROOT / f"ml/data/processed/{task}/test.csv"
    if not path.exists():
        raise SystemExit(f"Test data not found: {path}\nRun the prepare scripts or pass --csv.")
    ai, human = [], []
    with open(path, newline="", encoding="utf-8") as f:
        for r in _csv.DictReader(f):
            text = (r.get("text") or r.get("code") or r.get("content") or "").strip()
            lab = str(r.get("label") or r.get("generated") or "").strip()
            if not text:
                continue
            label = 1 if lab in ("1", "ai", "AI", "generated", "True", "true") else 0
            (ai if label == 1 else human).append(
                {"text": text, "label": label, "source": r.get("source", task)})
    rnd = random.Random(seed)
    rnd.shuffle(ai); rnd.shuffle(human)
    chosen = ai[:n_ai] + human[:n_human]
    if len(chosen) < n_ai + n_human:
        print(f"WARNING: only {len(ai)} AI / {len(human)} human available.")
    rnd.shuffle(chosen)
    return chosen


def score_real(task, samples):
    import numpy as np
    import onnxruntime as ort
    if task == "essay":
        from transformers import AutoTokenizer
        tok = AutoTokenizer.from_pretrained(str(ROOT / "src/main/resources/models/essay_tokenizer"))
        sess = ort.InferenceSession(str(ROOT / "src/main/resources/models/essay_model.onnx"),
                                    providers=["CPUExecutionProvider"])

        def softmax(x):
            e = np.exp(x - x.max()); return e / e.sum()

        def doc_score(text):  # chunk-and-aggregate, no truncation (matches the app)
            ids_all = tok(text, add_special_tokens=False)["input_ids"]
            if not ids_all:
                return 0.0
            cls, sep = tok.cls_token_id, tok.sep_token_id
            scores, i = [], 0
            while i < len(ids_all):
                w = ids_all[i:i + 382]
                ids = np.array([[cls] + w + [sep]], dtype=np.int64)
                attn = np.ones_like(ids)
                lg = sess.run(None, {"input_ids": ids, "attention_mask": attn})[0][0]
                scores.append(float(softmax(lg)[1]))
                if i + 382 >= len(ids_all):
                    break
                i += 320
            s = np.array(scores)
            trim = int(len(s) * 0.1)
            tr = np.sort(s)[trim:len(s) - trim] if len(s) > 2 else s
            return float(0.6 * tr.mean() + 0.4 * s.max())

        out = []
        for j, smp in enumerate(samples):
            out.append({**smp, "id": j, "score": doc_score(smp["text"])})
            if (j + 1) % 500 == 0:
                print(f"  scored {j + 1}/{len(samples)}")
        return out
    else:
        sess = ort.InferenceSession(str(ROOT / "src/main/resources/models/code_model.onnx"),
                                    providers=["CPUExecutionProvider"])
        iname = sess.get_inputs()[0].name
        out = []
        for j, smp in enumerate(samples):
            res = sess.run(None, {iname: np.array([[smp["text"]]])})
            probs = res[-1]
            score = float(probs[0][1]) if hasattr(probs[0], "__len__") else float(probs[0])
            out.append({**smp, "id": j, "score": score})
        return out


# ── Metrics ───────────────────────────────────────────────────────────────────
def confusion(items, t):
    tp = fp = tn = fn = 0
    for it in items:
        ai = it["score"] >= t
        y = it["label"]
        if ai and y == 1: tp += 1
        elif ai and y == 0: fp += 1
        elif (not ai) and y == 0: tn += 1
        else: fn += 1
    return tp, fp, tn, fn


def _r(p, w):
    return None if w == 0 else p / w


def metrics(tp, fp, tn, fn):
    prec = _r(tp, tp + fp); rec = _r(tp, tp + fn); fpr = _r(fp, fp + tn)
    acc = _r(tp + tn, tp + fp + tn + fn)
    f1 = None
    if prec and rec and (prec + rec) > 0:
        f1 = 2 * prec * rec / (prec + rec)
    return {"tp": tp, "fp": fp, "tn": tn, "fn": fn,
            "precision": prec, "recall": rec, "fpr": fpr, "f1": f1, "accuracy": acc}


def sweep(items):
    rows = []
    for t in THRESHOLDS:
        m = metrics(*confusion(items, t)); m["threshold"] = t
        rows.append(m)
    return rows


def recommend(rows, max_fpr):
    ok = [r for r in rows if r["fpr"] is not None and r["fpr"] <= max_fpr and r["recall"] is not None]
    if ok:
        # max recall within FP budget; tie-break by lower FPR
        return sorted(ok, key=lambda r: (-r["recall"], r["fpr"]))[0]
    return sorted(rows, key=lambda r: (r["fpr"] if r["fpr"] is not None else 1.0))[0]


def per_source(items, t):
    by = {}
    for it in items:
        s = by.setdefault(it["source"], {"n": 0, "correct": 0, "label": it["label"]})
        s["n"] += 1
        pred = 1 if it["score"] >= t else 0
        s["correct"] += int(pred == it["label"])
    for s in by.values():
        s["accuracy"] = s["correct"] / s["n"] if s["n"] else None
    return dict(sorted(by.items(), key=lambda kv: kv[0]))


def examples(items, t, n=5):
    fp = [it["id"] for it in items if it["label"] == 0 and it["score"] >= t][:n]
    fn = [it["id"] for it in items if it["label"] == 1 and it["score"] < t][:n]
    return fp, fn


# ── Report ────────────────────────────────────────────────────────────────────
def fmt(v, pct=False):
    if v is None: return "  —  "
    return f"{v*100:5.1f}%" if pct else f"{v:5.3f}"


def build_report(task, mode, items, max_fpr):
    rows = sweep(items)
    rec = recommend(rows, max_fpr)
    default = next(r for r in rows if r["threshold"] == 0.50)
    n_ai = sum(it["label"] for it in items)
    fp_ids, fn_ids = examples(items, rec["threshold"])
    return {
        "task": task, "mode": mode, "n": len(items), "n_ai": n_ai,
        "n_human": len(items) - n_ai, "max_fpr": max_fpr,
        "sweep": rows, "recommended": rec, "default_0_50": default,
        "per_source": per_source(items, rec["threshold"]),
        "fp_examples": fp_ids, "fn_examples": fn_ids,
    }


def render_md(rep):
    L = []
    L.append(f"# Detector benchmark — {rep['task']} ({rep['mode']})")
    if rep["mode"] == "synthetic":
        L.append("\n> (!) **SYNTHETIC / illustrative scores — NOT your model.** "
                 "Shows the report format. Run without --synthetic for real numbers.\n")
    L.append(f"- Samples: **{rep['n']}**  (AI={rep['n_ai']}, human={rep['n_human']}, "
             f"AI rate={rep['n_ai']/rep['n']:.0%})")
    L.append(f"- False-positive budget: <= {rep['max_fpr']:.0%}\n")

    L.append("## Threshold sweep\n")
    L.append("| thr | TP | FP | TN | FN | precision | recall | FPR | F1 | acc |")
    L.append("|----:|---:|---:|---:|---:|----------:|-------:|----:|---:|----:|")
    for r in rep["sweep"]:
        mark = " <==" if r["threshold"] == rep["recommended"]["threshold"] else ""
        L.append(f"| {r['threshold']:.2f} | {r['tp']} | {r['fp']} | {r['tn']} | {r['fn']} "
                 f"| {fmt(r['precision'])} | {fmt(r['recall'])} | {fmt(r['fpr'])} "
                 f"| {fmt(r['f1'])} | {fmt(r['accuracy'])} |{mark}")

    rc, df = rep["recommended"], rep["default_0_50"]
    L.append(f"\n## Recommended operating point: threshold = **{rc['threshold']:.2f}**\n")
    if rc["fpr"] is not None and rc["fpr"] > rep["max_fpr"]:
        L.append(f"> (!) **No threshold meets the FP budget of {rep['max_fpr']:.0%}.** This is the "
                 f"lowest-FPR point ({fmt(rc['fpr'], True).strip()}); the model cannot be operated "
                 f"within budget by threshold alone — retraining / probability calibration is needed.\n")
    L.append(f"- precision **{fmt(rc['precision'], True)}**, recall **{fmt(rc['recall'], True)}**, "
             f"FPR **{fmt(rc['fpr'], True)}**, F1 {fmt(rc['f1'])}, accuracy {fmt(rc['accuracy'], True)}")
    L.append(f"- **{rc['fp']} humans wrongly flagged** (false positives), "
             f"**{rc['fn']} AI works missed** (false negatives)")
    L.append(f"\n### vs default threshold 0.50")
    L.append(f"- 0.50 → FP **{df['fp']}** (FPR {fmt(df['fpr'], True)}), recall {fmt(df['recall'], True)}")
    L.append(f"- {rc['threshold']:.2f} → FP **{rc['fp']}** (FPR {fmt(rc['fpr'], True)}), "
             f"recall {fmt(rc['recall'], True)}")
    saved = df["fp"] - rc["fp"]
    L.append(f"- **{saved} fewer wrongful accusations** by moving the threshold "
             f"(cost: {(rc['fn'] - df['fn'])} more AI missed)")

    L.append("\n## Per-source accuracy (at recommended threshold)\n")
    L.append("| source | label | n | accuracy |")
    L.append("|--------|:-----:|--:|---------:|")
    for src, s in rep["per_source"].items():
        L.append(f"| {src} | {'AI' if s['label']==1 else 'human'} | {s['n']} | {fmt(s['accuracy'], True)} |")

    L.append(f"\n## Hardest cases")
    L.append(f"- example false positives (human → flagged AI), ids: {rep['fp_examples']}")
    L.append(f"- example false negatives (AI → passed as human), ids: {rep['fn_examples']}")
    L.append("\n_Read FP first: those are the students you'd wrongly accuse. "
             "The recommended threshold is chosen to keep that rate within budget._")
    return "\n".join(L)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--task", choices=["essay", "code"], required=True)
    ap.add_argument("--n-ai", type=int, default=2000)
    ap.add_argument("--n-human", type=int, default=3000)
    ap.add_argument("--max-fpr", type=float, default=0.02)
    ap.add_argument("--synthetic", action="store_true", help="self-contained demo, fake scores")
    ap.add_argument("--csv", default=None, help="override test CSV path (real mode)")
    ap.add_argument("--root", default=None, help="repo root holding models/ and ml/data/ (real mode)")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    if args.root:  # run against another checkout's models + data
        global ROOT, RESULTS
        ROOT = Path(args.root).resolve()
        RESULTS = ROOT / "ml/eval/results"

    if args.synthetic:
        items = synthesize(args.task, args.n_ai, args.n_human, args.seed)
        mode = "synthetic"
    else:
        samples = load_real(args.task, args.csv, args.n_ai, args.n_human, args.seed)
        print(f"Scoring {len(samples)} {args.task} samples with the ONNX model…")
        items = score_real(args.task, samples)
        mode = "real"

    rep = build_report(args.task, mode, items, args.max_fpr)
    md = render_md(rep)
    print("\n" + md)

    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / f"benchmark_{args.task}.md").write_text(md, encoding="utf-8")
    (RESULTS / f"benchmark_{args.task}.json").write_text(
        json.dumps(rep, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\nSaved: {RESULTS / ('benchmark_' + args.task + '.md')}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
