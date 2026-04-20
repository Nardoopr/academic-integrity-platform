"""
Обучение классификатора human vs AI Python-кода.
Pipeline: TF-IDF (char + word n-grams) → LogisticRegression.
Экспортируется целиком в ONNX на следующем шаге.
"""
import sys
from pathlib import Path
import joblib
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from eval.metrics import save_classification_report

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data" / "processed" / "code"
RUN_DIR = ROOT / "runs" / "code_logreg"
RESULTS = ROOT / "eval" / "results" / "code"
RUN_DIR.mkdir(parents=True, exist_ok=True)
RESULTS.mkdir(parents=True, exist_ok=True)


def load(name):
    parquet = DATA / f"{name}.parquet"
    csv_file = DATA / f"{name}.csv"
    if parquet.exists():
        df = pd.read_parquet(parquet)
    else:
        df = pd.read_csv(csv_file)
    return df["code"].astype(str).values, df["label"].astype(int).values


def main():
    X_train, y_train = load("train")
    X_val, y_val = load("val")
    X_test, y_test = load("test")
    print(f"train={len(X_train)}, val={len(X_val)}, test={len(X_test)}")

    # TF-IDF word unigrams — skl2onnx требует (1,1) чтобы избежать n-gram ambiguity
    tfidf = TfidfVectorizer(
        analyzer="word",
        ngram_range=(1, 1),
        token_pattern=r"\b\w+\b",
        min_df=2,
        max_df=0.95,
        max_features=50000,
        sublinear_tf=True,
    )
    clf = LogisticRegression(max_iter=1000, C=4.0, n_jobs=-1)
    pipe = Pipeline([("tfidf", tfidf), ("clf", clf)])

    print("Обучение...")
    pipe.fit(X_train, y_train)

    # Оценка на val
    val_acc = pipe.score(X_val, y_val)
    print(f"val accuracy: {val_acc:.4f}")

    # Детальный отчёт на test
    y_pred = pipe.predict(X_test)
    y_prob = pipe.predict_proba(X_test)[:, 1]
    save_classification_report(y_test, y_pred, y_prob, RESULTS, model_name="code_logreg")

    # Сохраняем pickle (для отладки, в прод идёт ONNX)
    out = RUN_DIR / "pipeline.joblib"
    joblib.dump(pipe, out)
    print(f"\n[OK] Pipeline сохранён в {out}")


if __name__ == "__main__":
    main()
