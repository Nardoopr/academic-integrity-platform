"""
Correctness evaluation for the essay detector on REAL teacher-labeled data.

The point of this script is the thing that matters most: measuring whether the
model is *right*, and choosing an operating threshold that prioritizes NOT
falsely accusing a human (a wrongful AI accusation is far costlier than a miss).

Input: `labeled-data.csv` exported from the platform at /admin/labeled-data.csv
(columns include `teacher_verdict` and `content`). The script re-runs the model
with the SAME chunk-and-aggregate inference the app uses (no truncation), then
sweeps decision thresholds and recommends one that keeps the false-positive rate
under a budget.

Usage:
    python ml/eval/correctness_eval.py --csv path/to/labeled-data.csv --max-fpr 0.02

Requires the trained model + tokenizer under src/main/resources/models/
(same as diagnose_essay_v4.py) and `pip install -r ml/requirements.txt`.
"""
import argparse
import csv
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent.parent
MODEL = ROOT / "src/main/resources/models/essay_model.onnx"
TOK = ROOT / "src/main/resources/models/essay_tokenizer"
WINDOW, STRIDE = 384, 320
THRESHOLDS = [0.30, 0.40, 0.50, 0.60, 0.70, 0.80, 0.85, 0.90, 0.95]


def softmax(x):
    e = np.exp(x - x.max())
    return e / e.sum()


def load_model():
    import onnxruntime as ort
    from transformers import AutoTokenizer
    if not MODEL.exists():
        sys.exit(f"Model not found: {MODEL}\nTrain/export it first (see ml/README.md).")
    tok = AutoTokenizer.from_pretrained(str(TOK))
    sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])
    return tok, sess


def predict_doc(tok, sess, text):
    """Chunk-and-aggregate over the WHOLE document (no truncation) — mirrors the
    fixed EssayDetectorService: 0.6*trimmed_mean(10%) + 0.4*max."""
    enc = tok(text, add_special_tokens=False)
    ids_all = enc["input_ids"]
    if not ids_all:
        return 0.0
    cls, sep = tok.cls_token_id, tok.sep_token_id
    scores = []
    i = 0
    while i < len(ids_all):
        window = ids_all[i: i + WINDOW - 2]
        ids = np.array([[cls] + window + [sep]], dtype=np.int64)
        attn = np.ones_like(ids)
        logits = sess.run(None, {"input_ids": ids, "attention_mask": attn})[0][0]
        scores.append(float(softmax(logits)[1]))
        if i + WINDOW - 2 >= len(ids_all):
            break
        i += STRIDE
    s = np.array(scores)
    trim = int(len(s) * 0.1)
    trimmed = np.sort(s)[trim: len(s) - trim] if len(s) > 2 else s
    return float(0.6 * trimmed.mean() + 0.4 * s.max())


def load_labeled(csv_path):
    """Return [(content, label)] where label is 1 for AI, 0 for HUMAN.
    Only binary verdicts with non-trivial content are kept."""
    rows = []
    with open(csv_path, newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            verdict = (r.get("teacher_verdict") or "").strip().upper()
            content = (r.get("content") or "").strip()
            if verdict not in ("AI", "HUMAN") or len(content) < 50:
                continue
            rows.append((content, 1 if verdict == "AI" else 0))
    return rows


def confusion(scores, labels, threshold):
    tp = fp = tn = fn = 0
    for sc, y in zip(scores, labels):
        pred_ai = sc >= threshold
        if pred_ai and y == 1:
            tp += 1
        elif pred_ai and y == 0:
            fp += 1
        elif not pred_ai and y == 0:
            tn += 1
        else:
            fn += 1
    return tp, fp, tn, fn


def rate(part, whole):
    return None if whole == 0 else part / whole


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--csv", default=str(ROOT / "labeled-data.csv"),
                    help="labeled-data.csv exported from /admin/labeled-data.csv")
    ap.add_argument("--max-fpr", type=float, default=0.02,
                    help="false-positive-rate budget for the recommended threshold")
    args = ap.parse_args()

    csv_path = Path(args.csv)
    if not csv_path.exists():
        sys.exit(f"CSV not found: {csv_path}\nExport it from the admin panel first.")

    data = load_labeled(csv_path)
    if not data:
        sys.exit("No usable AI/HUMAN labels with content >= 50 chars in the CSV yet.")

    n_ai = sum(y for _, y in data)
    n_human = len(data) - n_ai
    print(f"Labeled examples: {len(data)}  (AI={n_ai}, HUMAN={n_human})")
    if n_ai == 0 or n_human == 0:
        print("WARNING: need both AI and HUMAN labels for a meaningful sweep.")

    tok, sess = load_model()
    print("Scoring with chunk-and-aggregate (no truncation)…")
    scores = [predict_doc(tok, sess, content) for content, _ in data]
    labels = [y for _, y in data]

    print(f"\n{'thr':>5} {'TP':>4} {'FP':>4} {'TN':>4} {'FN':>4} "
          f"{'precision':>9} {'recall':>7} {'FPR':>6} {'F1':>6}")
    print("-" * 60)
    best = None  # (recall, threshold, stats) among those within FPR budget
    for t in THRESHOLDS:
        tp, fp, tn, fn = confusion(scores, labels, t)
        prec = rate(tp, tp + fp)
        rec = rate(tp, tp + fn)
        fpr = rate(fp, fp + tn)
        f1 = None
        if prec is not None and rec is not None and (prec + rec) > 0:
            f1 = 2 * prec * rec / (prec + rec)

        def fmt(v):
            return "   —  " if v is None else f"{v:6.3f}"

        print(f"{t:>5.2f} {tp:>4} {fp:>4} {tn:>4} {fn:>4} "
              f"{fmt(prec):>9} {fmt(rec):>7} {fmt(fpr):>6} {fmt(f1):>6}")

        if fpr is not None and fpr <= args.max_fpr and rec is not None:
            if best is None or rec > best[0]:
                best = (rec, t, (tp, fp, tn, fn, prec, rec, fpr))

    print()
    if best is not None:
        _, t, (tp, fp, tn, fn, prec, rec, fpr) = best
        print(f"RECOMMENDED threshold = {t:.2f}  "
              f"(FPR={fpr:.3f} <= {args.max_fpr}, recall={rec:.3f}, "
              f"precision={prec:.3f})")
        print("Rationale: highest recall while keeping wrongful AI accusations "
              f"(FPR) within the {args.max_fpr:.0%} budget.")
    else:
        print(f"No threshold meets FPR <= {args.max_fpr:.0%} on this data. "
              "Collect more labels, or raise the threshold and accept lower recall.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
