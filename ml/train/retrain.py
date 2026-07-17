"""
Champion/challenger retraining — one turn of the data flywheel.

Folds the platform's teacher-labeled data (exported at /admin/labeled-data.csv)
into the training set, retrains a CHALLENGER using the existing proven pipeline,
evaluates champion (current model) vs challenger on the FROZEN holdout, and
promotes the challenger ONLY if it does not increase false accusations (FPR) and
does not regress recall. Default is a dry run; pass --promote to actually swap.

This reuses train/train_<task>_*.py + export/export_<task>_to_onnx.py and the
scorer in eval/benchmark.py — no training logic is duplicated.

Examples:
  # dry run: see whether the new labels would improve the code detector
  python ml/train/retrain.py --task code --labeled labeled-data.csv

  # actually promote if the gate passes
  python ml/train/retrain.py --task code --labeled labeled-data.csv --promote

  # essay (heavy: this kicks off the DistilBERT fine-tune on your GPU)
  python ml/train/retrain.py --task essay --labeled labeled-data.csv --promote
"""
import argparse
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]          # ml/
PROJECT = ROOT.parent
sys.path.insert(0, str(ROOT / "eval"))
import benchmark  # noqa: E402  (stdlib-only at import time)

def build_tasks(root_ml, project):
    return {
        "code": {
            "train": root_ml / "train" / "train_code_logreg.py",
            "export": root_ml / "export" / "export_code_to_onnx.py",
            "data": root_ml / "data" / "processed" / "code",
            "text_col": "code",
            "onnx": project / "src/main/resources/models/code_model.onnx",
            "model_version": "code_v1",
        },
        "essay": {
            "train": root_ml / "train" / "train_essay_bert.py",
            "export": root_ml / "export" / "export_essay_to_onnx.py",
            "data": root_ml / "data" / "processed" / "essay",
            "text_col": "text",
            "onnx": project / "src/main/resources/models/essay_model.onnx",
            "model_version": "essay_v3",
        },
    }


TASKS = build_tasks(ROOT, PROJECT)


def _pct(v):
    return "  —  " if v is None else f"{v*100:.1f}%"


# ── Promotion gate (pure — unit-tested) ───────────────────────────────────────
def decide_promotion(champion, challenger, max_fpr, recall_tol=0.01):
    """Both metric dicts are measured on the SAME frozen holdout at the SAME
    threshold. Priority: never ship a model that accuses MORE humans."""
    reasons = []
    cf, cr = challenger.get("fpr"), challenger.get("recall")
    pf, pr = champion.get("fpr"), champion.get("recall")

    if cf is None or cf > max_fpr:
        reasons.append(f"challenger FPR {_pct(cf)} exceeds budget {_pct(max_fpr)}")
    if pf is not None and cf is not None and cf > pf + 0.005:
        reasons.append(f"challenger FPR worse than champion ({_pct(cf)} > {_pct(pf)})")
    if pr is not None and cr is not None and cr < pr - recall_tol:
        reasons.append(f"challenger recall regressed ({_pct(cr)} < {_pct(pr)})")

    promote = not reasons
    if promote:
        reasons.append("challenger meets the FP budget and does not regress vs champion")
    return promote, reasons


# ── Data merge: fold platform labels into the training set ────────────────────
def merge_platform_labels(task, labeled_csv):
    """Append teacher-labeled (AI/HUMAN) submissions for this task to the base
    train file. Returns (train_path, backup_path) so the caller can restore."""
    import pandas as pd

    cfg = TASKS[task]
    text_col = cfg["text_col"]
    base_parquet = cfg["data"] / "train.parquet"
    base_csv = cfg["data"] / "train.csv"
    train_path = base_parquet if base_parquet.exists() else base_csv
    if not train_path.exists():
        raise SystemExit(f"Base train data not found in {cfg['data']}")

    base = pd.read_parquet(train_path) if train_path.suffix == ".parquet" else pd.read_csv(train_path)

    add = pd.read_csv(labeled_csv)
    add = add[add["model_version"].astype(str) == cfg["model_version"]]
    add = add[add["teacher_verdict"].isin(["AI", "HUMAN"])]
    rows = pd.DataFrame({
        text_col: add["content"].astype(str),
        "label": (add["teacher_verdict"] == "AI").astype(int),
    })
    rows = rows[rows[text_col].str.len() >= 50]

    before = len(base)
    merged = pd.concat([base[[text_col, "label"]], rows], ignore_index=True)
    merged = merged.drop_duplicates(subset=[text_col]).reset_index(drop=True)
    print(f"Merged platform labels: base={before}, +{len(rows)} labeled, "
          f"deduped total={len(merged)}")

    backup = train_path.with_suffix(train_path.suffix + ".bak")
    shutil.copy2(train_path, backup)
    if train_path.suffix == ".parquet":
        merged.to_parquet(train_path, index=False)
    else:
        merged.to_csv(train_path, index=False)
    return train_path, backup


def run(script):
    print(f"\n$ {sys.executable} {script}")
    subprocess.run([sys.executable, str(script)], cwd=str(ROOT), check=True)


def evaluate(task, samples, threshold):
    scored = benchmark.score_real(task, samples)  # scores with whatever ONNX is on disk now
    return benchmark.metrics(*benchmark.confusion(scored, threshold))


def main():
    global ROOT, PROJECT, TASKS
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--task", choices=list(TASKS), required=True)
    ap.add_argument("--labeled", default=str(PROJECT / "labeled-data.csv"),
                    help="labeled-data.csv from /admin/labeled-data.csv")
    ap.add_argument("--n-ai", type=int, default=2000)
    ap.add_argument("--n-human", type=int, default=3000)
    ap.add_argument("--threshold", type=float, default=0.50,
                    help="operating threshold for the champion/challenger comparison")
    ap.add_argument("--max-fpr", type=float, default=0.02)
    ap.add_argument("--no-merge", action="store_true", help="retrain on base data only")
    ap.add_argument("--root", default=None, help="repo root holding models/ and ml/data/")
    ap.add_argument("--promote", action="store_true",
                    help="actually swap the model if the gate passes (default: dry run)")
    args = ap.parse_args()

    if args.root:  # run against another checkout (its scripts, data, models)
        PROJECT = Path(args.root).resolve()
        ROOT = PROJECT / "ml"
        TASKS = build_tasks(ROOT, PROJECT)
        benchmark.ROOT = PROJECT
        benchmark.RESULTS = PROJECT / "ml/eval/results"

    cfg = TASKS[args.task]
    if not cfg["onnx"].exists():
        raise SystemExit(f"Champion model not found: {cfg['onnx']} (train one first).")

    # frozen holdout, loaded once
    samples = benchmark.load_real(args.task, None, args.n_ai, args.n_human, seed=42)
    print(f"Holdout: {len(samples)} samples")

    print("\n[1/4] Evaluating CHAMPION (current model)…")
    champion = evaluate(args.task, samples, args.threshold)

    champ_backup = cfg["onnx"].with_suffix(".onnx.champion")
    shutil.copy2(cfg["onnx"], champ_backup)
    kept_challenger = False
    try:
        train_backup = None
        if not args.no_merge:
            print("\n[2/4] Folding in platform labels...")
            _, train_backup = merge_platform_labels(args.task, args.labeled)
        try:
            print("\n[3/4] Training CHALLENGER...")
            t0 = time.time()
            run(cfg["train"])
            run(cfg["export"])
            print(f"trained in {time.time() - t0:.0f}s")
            print("\n[4/4] Evaluating CHALLENGER...")
            challenger = evaluate(args.task, samples, args.threshold)
        finally:
            if train_backup:  # always restore the original training file
                shutil.move(str(train_backup), str(train_backup).removesuffix(".bak"))

        promote, reasons = decide_promotion(champion, challenger, args.max_fpr)

        print("\n" + "=" * 64)
        print(f"CHAMPION   : FPR {_pct(champion['fpr'])}  recall {_pct(champion['recall'])}  "
              f"F1 {champion['f1']}")
        print(f"CHALLENGER : FPR {_pct(challenger['fpr'])}  recall {_pct(challenger['recall'])}  "
              f"F1 {challenger['f1']}")
        print(f"DECISION   : {'PROMOTE' if promote else 'KEEP CHAMPION'}")
        for r in reasons:
            print(f"  - {r}")
        print("=" * 64)

        if promote and args.promote:
            archive = ROOT / "runs" / f"{args.task}_champion_{int(time.time())}.onnx"
            archive.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(str(champ_backup), str(archive))
            kept_challenger = True
            print(f"Promoted challenger. Previous champion archived -> {archive}")
        elif promote:
            print("Gate passed, but --promote not set: champion restored (dry run).")
        else:
            print("Gate failed: champion restored.")
    finally:
        # на любой исход/сбой: если не приняли челленджера — вернуть чемпиона
        if not kept_challenger:
            shutil.copy2(str(champ_backup), str(cfg["onnx"]))
        if champ_backup.exists():
            champ_backup.unlink()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
