# Essay Detector v3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Retrain the essay detector on argumentative-essay-format data (DAIGT + RAID adversarial) and add chunk-and-aggregate inference so the Java service correctly flags long ChatGPT essays and returns per-paragraph P(AI) spans.

**Architecture:** Extend the existing ONNX-in-Spring-Boot pipeline. Python side: new data prep + retrain DistilBERT on a mixed, adversarial-inclusive dataset at seq 384. Java side: add chunked inference + span output in `EssayDetectorService` — model contract stays identical (input_ids / attention_mask → 2-class logits).

**Tech Stack:** Python 3.10 (.venv), HuggingFace `transformers` + `datasets` + `optimum`, scikit-learn, ONNX Runtime 1.x, Java 17, Spring Boot 4.0.3, DJL HuggingFace Tokenizers, Lombok.

**Spec:** [docs/superpowers/specs/2026-04-20-essay-detector-v3-design.md](../specs/2026-04-20-essay-detector-v3-design.md)

---

## File Structure

**New:**
- `ml/scripts/download_daigt.py` — HF pull of `thedrcat/daigt-v2-train-dataset` → `ml/data/raw/daigt.csv`
- `ml/scripts/download_raid.py` — HF pull of `liamdugan/raid` paraphrased/humanized English essays → `ml/data/raw/raid.csv`
- `ml/scripts/prepare_essay_dataset_v3.py` — merge 4 sources, dedupe, balance, stratified split; write `ml/data/processed/essay_v3/{train,val,test,test_adversarial}.csv`
- `src/main/java/com/academic/platform/dto/DetectionSpan.java` — `{ startChar, endChar, pAi, text }`

**Modified:**
- `ml/train/train_essay_bert.py` — point to `essay_v3`, `MAX_LENGTH=384`, batch 8 + grad-accum 2, 3 epochs, per-source F1 + adversarial eval in `metrics.json`
- `ml/diagnose_essay_v4.py` — add chunked-inference test, fail-exit on any threshold miss
- `src/main/java/com/academic/platform/dto/DetectionResult.java` — add `List<DetectionSpan> spans`
- `src/main/java/com/academic/platform/service/EssayDetectorService.java` — add `analyzeDetailed(String)`; `analyze(String)` delegates; implement chunk-and-aggregate

**Artifacts replaced (at the end, only if acceptance gate passes):**
- `src/main/resources/models/essay_model.onnx`
- `src/main/resources/models/essay_tokenizer/{tokenizer.json,vocab.txt,special_tokens_map.json,tokenizer_config.json}`
- `ml/eval/results/essay/metrics.json`

---

## Task 1: Download DAIGT v2

**Files:**
- Create: `ml/scripts/download_daigt.py`

- [ ] **Step 1: Write the download script**

```python
"""Download DAIGT v2 (LLM — Detect AI Generated Text, Kaggle → HF mirror)
and normalize to (text, label, source) CSV."""
from pathlib import Path
import pandas as pd
from datasets import load_dataset

OUT = Path(__file__).resolve().parents[1] / "data" / "raw"
OUT.mkdir(parents=True, exist_ok=True)
DEST = OUT / "daigt.csv"

print("Loading thedrcat/daigt-v2-train-dataset ...")
ds = load_dataset("thedrcat/daigt-v2-train-dataset", split="train")
df = ds.to_pandas()

# Schema: expects columns 'text' and 'label' (0=human, 1=ai) in DAIGT v2.
# Fallback: some mirrors use 'generated' {0,1}. Normalize.
if "label" not in df.columns and "generated" in df.columns:
    df = df.rename(columns={"generated": "label"})
df["label"] = df["label"].astype(int)
df["source"] = "daigt"
df = df[["text", "label", "source"]].dropna()
df["text"] = df["text"].astype(str).str.strip()

print(f"rows={len(df)}  class_counts={df['label'].value_counts().to_dict()}")
df.to_csv(DEST, index=False)
print(f"saved -> {DEST}")
```

- [ ] **Step 2: Run**

Run: `cd ml && ./.venv/Scripts/python.exe scripts/download_daigt.py`
Expected: prints row count (~44k rows), file `ml/data/raw/daigt.csv` exists, `class_counts` shows both labels non-zero.

- [ ] **Step 3: Commit**

```bash
cd D:/github/academic-integrity-platform
git add ml/scripts/download_daigt.py
git commit -m "ml: add DAIGT v2 download script"
```

---

## Task 2: Download RAID adversarial subset

**Files:**
- Create: `ml/scripts/download_raid.py`

- [ ] **Step 1: Write the download script**

```python
"""Download RAID (Dugan et al., ACL 2024) adversarial AI-text benchmark,
keep only English essay-like domains with paraphrase/humanize attacks."""
from pathlib import Path
import pandas as pd
from datasets import load_dataset

OUT = Path(__file__).resolve().parents[1] / "data" / "raw"
OUT.mkdir(parents=True, exist_ok=True)
DEST = OUT / "raid.csv"

# RAID has many configs; 'raid' train split carries attack metadata.
print("Loading liamdugan/raid ...")
try:
    ds = load_dataset("liamdugan/raid", "raid", split="train")
except Exception as e:
    print(f"Primary load failed ({e}); falling back to default split.")
    ds = load_dataset("liamdugan/raid", split="train")

df = ds.to_pandas()

# Keep essays/opinion-like domains and attacks we care about.
keep_domains = {"abstracts", "books", "news", "reviews", "recipes", "reddit"}
attack_col = "attack" if "attack" in df.columns else None
domain_col = "domain" if "domain" in df.columns else None

if domain_col:
    df = df[df[domain_col].isin(keep_domains)]
if attack_col:
    df = df[df[attack_col].isin({"none", "paraphrase", "synonym", "homoglyph", "insert_paragraphs"})]

# RAID label: 'model' == 'human' → 0, else 1
if "model" in df.columns:
    df["label"] = (df["model"].astype(str).str.lower() != "human").astype(int)
elif "label" not in df.columns:
    raise SystemExit("Cannot infer label column from RAID schema")

df["source"] = "raid"
df = df[["text", "label", "source"]].dropna()
df["text"] = df["text"].astype(str).str.strip()

# Cap at ~20k per class to avoid pulling 5GB of data through
df = df.groupby("label", group_keys=False).apply(
    lambda g: g.sample(n=min(len(g), 20000), random_state=42)
).reset_index(drop=True)

print(f"rows={len(df)}  class_counts={df['label'].value_counts().to_dict()}")
df.to_csv(DEST, index=False)
print(f"saved -> {DEST}")
```

- [ ] **Step 2: Run**

Run: `cd ml && ./.venv/Scripts/python.exe scripts/download_raid.py`
Expected: file `ml/data/raw/raid.csv`, row count ≥ 10k, both classes present.
Failure mode: HF access blocked — if so, open issue and try the fallback `artem9k/ai-text-detection-pile` (schema: `{text, source}` where `source=="human"` means label 0). Not auto-implemented; manual swap.

- [ ] **Step 3: Commit**

```bash
git add ml/scripts/download_raid.py
git commit -m "ml: add RAID adversarial download script"
```

---

## Task 3: Prepare v3 dataset (merge + balance + split + adversarial holdout)

**Files:**
- Create: `ml/scripts/prepare_essay_dataset_v3.py`

- [ ] **Step 1: Write prepare script**

```python
"""Build essay_v3 dataset.

Inputs: ml/data/raw/{daigt,raid,hc3,gpt_wiki_intro}.csv (each with text,label,source)
Outputs: ml/data/processed/essay_v3/{train.csv,val.csv,test.csv,test_adversarial.csv}

Rules:
 - 300 <= len(text) <= 4000 chars
 - normalized-dedup (lowercased, collapsed whitespace) across all sources
 - per-source cap: daigt 20k/class, raid 5k/class, hc3 5k/class, gpt_wiki 5k/class
 - balance to min(human,ai); target ~35k/class after merge
 - carve test_adversarial: 2k RAID rows (1k/class) never in train/val/test
 - stratified 80/10/10 on remaining by (source,label)
"""
import re
from pathlib import Path
import pandas as pd
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
OUT = ROOT / "data" / "processed" / "essay_v3"
OUT.mkdir(parents=True, exist_ok=True)

MIN_CHARS, MAX_CHARS = 300, 4000
SEED = 42
CAPS = {"daigt": 20000, "raid": 5000, "hc3": 5000, "gpt_wiki_intro": 5000}


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s.strip().lower())


def load(name: str) -> pd.DataFrame:
    path = RAW / f"{name}.csv"
    if not path.exists():
        print(f"  [skip] {path} missing")
        return pd.DataFrame(columns=["text", "label", "source"])
    df = pd.read_csv(path)
    if "source" not in df.columns:
        df["source"] = name
    df = df[["text", "label", "source"]].dropna()
    df["text"] = df["text"].astype(str).str.strip()
    df = df[df["text"].str.len().between(MIN_CHARS, MAX_CHARS)]
    return df


frames = []
for name, cap in CAPS.items():
    df = load(name)
    if df.empty:
        continue
    df = df.groupby("label", group_keys=False).apply(
        lambda g: g.sample(n=min(len(g), cap), random_state=SEED)
    ).reset_index(drop=True)
    print(f"  {name}: {len(df)} rows, classes={df['label'].value_counts().to_dict()}")
    frames.append(df)

if not frames:
    raise SystemExit("No raw datasets loaded. Run download_* scripts first.")

df = pd.concat(frames, ignore_index=True)
df["_key"] = df["text"].map(norm)
df = df.drop_duplicates(subset=["_key"]).drop(columns=["_key"])

# Carve adversarial holdout first (RAID only, balanced 1k/class)
raid = df[df["source"] == "raid"]
if len(raid) >= 2000 and raid["label"].nunique() == 2:
    adv = raid.groupby("label", group_keys=False).apply(
        lambda g: g.sample(n=min(1000, len(g)), random_state=SEED)
    ).reset_index(drop=True)
    df = df.drop(index=adv.index if adv.index.isin(df.index).all() else [], errors="ignore")
    # Safer: remove by content key
    adv_keys = set(adv["text"].map(norm))
    df = df[~df["text"].map(norm).isin(adv_keys)]
else:
    adv = pd.DataFrame(columns=df.columns)
    print("  [warn] not enough RAID for adversarial holdout")

# Balance remaining classes
min_count = df["label"].value_counts().min()
min_count = min(min_count, 35000)
df = df.groupby("label", group_keys=False).apply(
    lambda g: g.sample(n=min_count, random_state=SEED)
).reset_index(drop=True)

print(f"\nFinal balanced: {len(df)}")
print(df.groupby(["source", "label"]).size().to_string())

# Stratified 80/10/10
strat = df["source"] + "_" + df["label"].astype(str)
train, tmp = train_test_split(df, test_size=0.2, stratify=strat, random_state=SEED)
strat_tmp = tmp["source"] + "_" + tmp["label"].astype(str)
val, test = train_test_split(tmp, test_size=0.5, stratify=strat_tmp, random_state=SEED)

train.to_csv(OUT / "train.csv", index=False)
val.to_csv(OUT / "val.csv", index=False)
test.to_csv(OUT / "test.csv", index=False)
adv.to_csv(OUT / "test_adversarial.csv", index=False)

print(f"\ntrain={len(train)} val={len(val)} test={len(test)} adv={len(adv)}")
print(f"saved -> {OUT}")
```

- [ ] **Step 2: Run**

Run: `cd ml && ./.venv/Scripts/python.exe scripts/prepare_essay_dataset_v3.py`
Expected: prints per-source counts, final balanced total ≈ 50–70k, writes 4 CSVs. `test_adversarial.csv` has ~2000 rows.

- [ ] **Step 3: Sanity-check output**

Run:
```bash
cd D:/github/academic-integrity-platform/ml && ./.venv/Scripts/python.exe -c "import pandas as pd, pathlib; p=pathlib.Path('data/processed/essay_v3'); [print(f.name, len(pd.read_csv(f)), pd.read_csv(f).groupby(['source','label']).size().to_dict()) for f in p.glob('*.csv')]"
```
Expected: train/val/test show both labels across multiple sources; test_adversarial only `raid`.

- [ ] **Step 4: Commit**

```bash
git add ml/scripts/prepare_essay_dataset_v3.py
git commit -m "ml: build essay_v3 dataset with adversarial holdout"
```

---

## Task 4: Update training script for v3

**Files:**
- Modify: `ml/train/train_essay_bert.py`

- [ ] **Step 1: Edit training constants**

Change in `ml/train/train_essay_bert.py`:

```python
# DATA path
DATA = ROOT / "data" / "processed" / "essay_v3"

# Hyperparams
MAX_LENGTH = 384
BATCH_SIZE = 8
GRAD_ACCUM = 2
EPOCHS = 3
LR = 2e-5
TRAIN_SUBSAMPLE = None   # use full train; dataset is already balanced/capped
EVAL_SUBSAMPLE = None
```

In `TrainingArguments`, add:
```python
gradient_accumulation_steps=GRAD_ACCUM,
```

- [ ] **Step 2: Add per-source + adversarial eval at end of `main()`**

After `trainer.save_model(...)`, add:

```python
import json
from pathlib import Path as _P

def eval_split(csv_path: _P, tag: str):
    if not csv_path.exists():
        print(f"  [skip] {csv_path}")
        return None
    df = pd.read_csv(csv_path)
    ds = Dataset.from_pandas(df[["text", "label"]], preserve_index=False).map(tokenize, batched=True, remove_columns=["text"])
    preds = trainer.predict(ds)
    y_true = preds.label_ids
    y_prob = torch.softmax(torch.tensor(preds.predictions), dim=-1).numpy()[:, 1]
    y_pred = np.argmax(preds.predictions, axis=-1)
    m = compute_binary_metrics(y_true, y_pred, y_prob)
    m["_n"] = int(len(df))
    print(f"  {tag}: {m}")
    return m

all_metrics = {}
all_metrics["test_overall"] = eval_split(DATA / "test.csv", "test_overall")
all_metrics["test_adversarial"] = eval_split(DATA / "test_adversarial.csv", "test_adversarial")

# Per-source F1 on test set
test_df = pd.read_csv(DATA / "test.csv")
for src in test_df["source"].unique():
    sub = test_df[test_df["source"] == src]
    if len(sub) < 20 or sub["label"].nunique() < 2:
        continue
    ds = Dataset.from_pandas(sub[["text", "label"]], preserve_index=False).map(tokenize, batched=True, remove_columns=["text"])
    p = trainer.predict(ds)
    yp = np.argmax(p.predictions, axis=-1)
    ypr = torch.softmax(torch.tensor(p.predictions), dim=-1).numpy()[:, 1]
    all_metrics[f"test_{src}"] = compute_binary_metrics(p.label_ids, yp, ypr)

with open(RESULTS / "metrics.json", "w", encoding="utf-8") as f:
    json.dump(all_metrics, f, indent=2)
print(f"\n[OK] metrics.json written with per-source + adversarial breakdown")
```

- [ ] **Step 3: Run training**

Run: `cd ml && ./.venv/Scripts/python.exe train/train_essay_bert.py 2>&1 | tee train_essay_v3.log`
Expected: ~45–70 min on GTX 1650; final log shows `test_overall`, `test_adversarial`, and per-source blocks in `metrics.json`. No OOM.

If OOM: lower `BATCH_SIZE=4`, `GRAD_ACCUM=4` (same effective batch).

- [ ] **Step 4: Verify metrics**

Run: `cat ml/eval/results/essay/metrics.json`
Expected:
- `test_overall.f1 >= 0.90`, `roc_auc >= 0.95`
- `test_adversarial.f1 >= 0.80`
- `test_daigt.f1 >= 0.90`
- `test_hc3.f1 >= 0.88` (no > 5-pt regression from v2)

If any fail: stop, analyze confusion matrix, consider rebalancing sources before promoting. Do NOT blindly proceed to export.

- [ ] **Step 5: Commit code changes (not model artifacts yet)**

```bash
git add ml/train/train_essay_bert.py
git commit -m "ml: train essay v3 on mixed+adversarial dataset, seq 384"
```

---

## Task 5: Export v3 model to ONNX (DO NOT promote yet)

**Files:**
- No changes to `ml/export/export_essay_to_onnx.py` — just run it.

- [ ] **Step 1: Export**

Run: `cd ml && ./.venv/Scripts/python.exe export/export_essay_to_onnx.py`
Expected: writes `src/main/resources/models/essay_model.onnx` (~256 MB) and refreshes `essay_tokenizer/`.

- [ ] **Step 2: Do NOT commit artifacts yet**

Artifacts stay working-tree only until acceptance gate (Task 6) passes. This lets us iterate on training without polluting git with large failed models.

---

## Task 6: Acceptance gate (diagnose_essay_v4 with chunked path)

**Files:**
- Modify: `ml/diagnose_essay_v4.py`

- [ ] **Step 1: Rewrite as acceptance gate with chunked inference**

Replace `ml/diagnose_essay_v4.py` with:

```python
"""Acceptance gate for essay_model v3. Tests both 384-token single-pass
and chunk-and-aggregate inference. Exits non-zero on any failure."""
import sys
from pathlib import Path
import numpy as np
import onnxruntime as ort
from transformers import AutoTokenizer

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "src/main/resources/models/essay_model.onnx"
TOK = ROOT / "src/main/resources/models/essay_tokenizer"

tok = AutoTokenizer.from_pretrained(str(TOK))
sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])

WINDOW = 384
STRIDE = 320


def softmax(x):
    e = np.exp(x - x.max())
    return e / e.sum()


def predict_single(text: str) -> float:
    enc = tok(text, truncation=True, max_length=WINDOW, add_special_tokens=True)
    ids = np.array([enc["input_ids"]], dtype=np.int64)
    attn = np.array([enc["attention_mask"]], dtype=np.int64)
    logits = sess.run(None, {"input_ids": ids, "attention_mask": attn})[0][0]
    return float(softmax(logits)[1])


def predict_chunked(text: str) -> tuple[float, list[float]]:
    enc = tok(text, add_special_tokens=False)
    ids_all = enc["input_ids"]
    cls, sep = tok.cls_token_id, tok.sep_token_id
    scores = []
    i = 0
    while i < len(ids_all):
        window = ids_all[i : i + WINDOW - 2]
        ids = [cls] + window + [sep]
        attn = [1] * len(ids)
        ids_np = np.array([ids], dtype=np.int64)
        attn_np = np.array([attn], dtype=np.int64)
        logits = sess.run(None, {"input_ids": ids_np, "attention_mask": attn_np})[0][0]
        scores.append(float(softmax(logits)[1]))
        if i + WINDOW - 2 >= len(ids_all):
            break
        i += STRIDE
    if not scores:
        return 0.0, []
    s = np.array(scores)
    trim = int(len(s) * 0.1)
    trimmed = np.sort(s)[trim : len(s) - trim] if len(s) > 2 else s
    doc = 0.6 * trimmed.mean() + 0.4 * s.max()
    return float(doc), scores


# --- samples (same 4 from v3 diagnosis + 1 long-essay case) ---
GPT_STUDENT = """..."""  # keep the exact 4 samples from diagnose_essay_v4.py as-is
GPT_HUMANIZED = """..."""
HUMAN_STUDENT = """..."""
GPT_PARAPHRASED = """..."""
GPT_LONG = (GPT_STUDENT + "\n\n" + GPT_PARAPHRASED) * 2  # ~1600 words

SAMPLES = [
    ("GPT_STUDENT",    GPT_STUDENT,    "AI"),
    ("GPT_HUMANIZED",  GPT_HUMANIZED,  "AI"),
    ("HUMAN_STUDENT",  HUMAN_STUDENT,  "HUMAN"),
    ("GPT_PARAPHRASED",GPT_PARAPHRASED,"AI"),
    ("GPT_LONG",       GPT_LONG,       "AI"),
]

failures = []
print(f"{'sample':<18} {'single':>7} {'chunked':>8}  verdict")
print("-" * 60)
for name, text, expected in SAMPLES:
    p_single = predict_single(text)
    p_chunk, _chunks = predict_chunked(text)
    use = p_chunk if len(text) > 2000 else p_single
    verdict = "AI" if use >= 0.5 else "HUMAN"
    ok = (expected == "AI"  and use >= 0.7) or (expected == "HUMAN" and use <= 0.3)
    marker = "OK" if ok else "FAIL"
    print(f"{name:<18} {p_single:>7.3f} {p_chunk:>8.3f}  {verdict} (exp {expected}) {marker}")
    if not ok:
        failures.append(name)

if failures:
    print(f"\n[FAIL] acceptance gate failed on: {failures}")
    sys.exit(1)
print("\n[PASS] acceptance gate green")
```

**NOTE to implementer:** copy the 4 existing sample strings from the current `diagnose_essay_v4.py` verbatim — do not re-paraphrase them. `GPT_LONG` is built by concatenation.

- [ ] **Step 2: Run the gate**

Run: `cd ml && ./.venv/Scripts/python.exe diagnose_essay_v4.py`
Expected: exit 0, all samples marked OK.

- [ ] **Step 3: If gate fails**

Do NOT proceed. Investigate — options:
- increase RAID share in `prepare_essay_dataset_v3.py` (cap 5k → 8k)
- train 1 extra epoch
- inspect failing sample tokens — is it a truncation artifact in chunked path?

Loop back to Task 3/4 until gate passes.

- [ ] **Step 4: Commit gate changes**

```bash
git add ml/diagnose_essay_v4.py
git commit -m "ml: acceptance gate for essay v3 (single + chunked + long)"
```

---

## Task 7: Java — add DetectionSpan DTO

**Files:**
- Create: `src/main/java/com/academic/platform/dto/DetectionSpan.java`
- Modify: `src/main/java/com/academic/platform/dto/DetectionResult.java`

- [ ] **Step 1: Create DetectionSpan**

```java
package com.academic.platform.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;

@Data
@Builder
@AllArgsConstructor
public class DetectionSpan {
    private int startChar;
    private int endChar;
    private double pAi;
    private String text;
}
```

- [ ] **Step 2: Add `spans` field to DetectionResult**

In `src/main/java/com/academic/platform/dto/DetectionResult.java`, add:

```java
import java.util.List;
// ... inside @Data @Builder class body:
private List<DetectionSpan> spans;
```

Final file:

```java
package com.academic.platform.dto;

import lombok.Builder;
import lombok.Data;
import java.util.List;

@Data
@Builder
public class DetectionResult {
    private Integer qualityScore;
    private Integer aiWrittenPercent;
    private String feedback;
    private String aiIndicators;
    private String humanIndicators;
    private String recommendation;
    private List<DetectionSpan> spans;
}
```

- [ ] **Step 3: Compile check**

Run: `./mvnw -q compile`
Expected: BUILD SUCCESS. Existing `FeedbackMessages.build()` doesn't set `spans`; that's fine — it defaults to null.

- [ ] **Step 4: Commit**

```bash
git add src/main/java/com/academic/platform/dto/DetectionSpan.java src/main/java/com/academic/platform/dto/DetectionResult.java
git commit -m "dto: add DetectionSpan + spans field for essay explainability"
```

---

## Task 8: Java — implement chunk-and-aggregate in EssayDetectorService

**Files:**
- Modify: `src/main/java/com/academic/platform/service/EssayDetectorService.java`

- [ ] **Step 1: Replace `analyze` + add `analyzeDetailed` + helpers**

Replace the body of `EssayDetectorService` (keep imports, constructor, `init`, `isAvailable`, `close`) with:

```java
    private static final int WINDOW = 384;
    private static final int STRIDE = 320;
    private static final double TRIM_FRAC = 0.1;
    private static final double W_MEAN = 0.6;
    private static final double W_MAX = 0.4;

    public DetectionResult analyze(String text) {
        return analyzeDetailed(text);
    }

    public DetectionResult analyzeDetailed(String text) {
        if (!available || text == null || text.isBlank()) {
            return null;
        }
        try {
            Encoding full = tokenizer.encode(text, false);  // no special tokens yet
            long[] allIds = full.getIds();
            long clsId = cls();
            long sepId = sep();

            List<ChunkResult> chunks = new ArrayList<>();
            int i = 0;
            while (i < allIds.length) {
                int end = Math.min(i + WINDOW - 2, allIds.length);
                int inner = end - i;
                long[] ids = new long[inner + 2];
                long[] attn = new long[inner + 2];
                ids[0] = clsId;
                System.arraycopy(allIds, i, ids, 1, inner);
                ids[inner + 1] = sepId;
                Arrays.fill(attn, 1L);

                double pAi = runOnce(ids, attn);
                // Map token window back to char offsets via full encoding
                int charStart = (i < full.getTokens().length) ? (int) full.getCharTokenSpans()[i].getStart() : 0;
                int charEnd = (end - 1 < full.getTokens().length) ? (int) full.getCharTokenSpans()[end - 1].getEnd() : text.length();
                chunks.add(new ChunkResult(charStart, charEnd, pAi));

                if (end >= allIds.length) break;
                i += STRIDE;
            }

            if (chunks.isEmpty()) {
                // Fallback: shorter-than-window text — single pass
                double pAi = runOnce(prepend(allIds, clsId, sepId), onesMask(allIds.length + 2));
                chunks.add(new ChunkResult(0, text.length(), pAi));
            }

            double docScore = aggregate(chunks);
            DetectionResult base = FeedbackMessages.build(docScore, "essay");
            if (base == null) return null;

            List<DetectionSpan> spans = new ArrayList<>();
            for (ChunkResult c : chunks) {
                int s = Math.max(0, Math.min(c.start, text.length()));
                int e = Math.max(s, Math.min(c.end, text.length()));
                String snippet = text.substring(s, e);
                spans.add(DetectionSpan.builder()
                        .startChar(s).endChar(e).pAi(c.pAi).text(snippet).build());
            }
            base.setSpans(spans);
            return base;
        } catch (Throwable t) {
            log.error("Essay inference error: {}", t.getMessage());
            return null;
        }
    }

    private double runOnce(long[] ids, long[] attn) throws OrtException {
        long[] shape = new long[]{1, ids.length};
        try (OnnxTensor idsT = OnnxTensor.createTensor(env, LongBuffer.wrap(ids), shape);
             OnnxTensor attnT = OnnxTensor.createTensor(env, LongBuffer.wrap(attn), shape)) {
            Map<String, OnnxTensor> inputs = new HashMap<>();
            inputs.put("input_ids", idsT);
            inputs.put("attention_mask", attnT);
            try (OrtSession.Result result = session.run(inputs)) {
                float[][] logits = (float[][]) result.get(0).getValue();
                return softmaxAiProbability(logits[0]);
            }
        }
    }

    private long cls() { return tokenizer.encode("").getIds()[0]; }  // [CLS]
    private long sep() { long[] ids = tokenizer.encode("").getIds(); return ids[ids.length - 1]; }

    private static long[] prepend(long[] inner, long cls, long sep) {
        long[] out = new long[inner.length + 2];
        out[0] = cls;
        System.arraycopy(inner, 0, out, 1, inner.length);
        out[out.length - 1] = sep;
        return out;
    }

    private static long[] onesMask(int n) {
        long[] a = new long[n];
        Arrays.fill(a, 1L);
        return a;
    }

    private static double aggregate(List<ChunkResult> chunks) {
        double[] scores = chunks.stream().mapToDouble(c -> c.pAi).sorted().toArray();
        int trim = (int) Math.floor(scores.length * TRIM_FRAC);
        double sum = 0;
        int cnt = 0;
        for (int k = trim; k < scores.length - trim; k++) { sum += scores[k]; cnt++; }
        double mean = cnt > 0 ? sum / cnt : scores[scores.length / 2];
        double max = scores[scores.length - 1];
        return W_MEAN * mean + W_MAX * max;
    }

    private static double softmaxAiProbability(float[] logits) {
        float m = Math.max(logits[0], logits[1]);
        double e0 = Math.exp(logits[0] - m);
        double e1 = Math.exp(logits[1] - m);
        return e1 / (e0 + e1);
    }

    private record ChunkResult(int start, int end, double pAi) {}
```

Add imports:
```java
import ai.onnxruntime.OrtException;
import com.academic.platform.dto.DetectionSpan;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
```

**Note on DJL `Encoding.getCharTokenSpans()`:** this is the supported API in DJL huggingface tokenizers 0.30+. If the installed version is older and returns null, fallback to approximating char offsets by `i * avg_chars_per_token`:
```java
int avg = Math.max(1, text.length() / Math.max(1, allIds.length));
int charStart = Math.min(text.length(), i * avg);
int charEnd = Math.min(text.length(), end * avg);
```
Use the approximation only if `full.getCharTokenSpans()` throws or returns null.

- [ ] **Step 2: Compile**

Run: `./mvnw -q compile`
Expected: BUILD SUCCESS.

If `getCharTokenSpans` doesn't exist on installed DJL version, switch to the fallback block above and re-compile.

- [ ] **Step 3: Commit**

```bash
git add src/main/java/com/academic/platform/service/EssayDetectorService.java
git commit -m "essay-detector: chunk-and-aggregate inference + per-chunk spans"
```

---

## Task 9: Promote model + smoke test via running app

**Files:**
- Artifacts already in place from Task 5.
- No new code.

- [ ] **Step 1: Run the full app**

Run: `./mvnw spring-boot:run` (background)
Expected log: `EssayDetectorService ready: classpath:models/essay_model.onnx`

- [ ] **Step 2: Smoke test — one long AI essay via web form**

Prepare one 800-word ChatGPT essay (from Task 6 samples' `GPT_LONG`). Submit through the student submission flow for an ESSAY assignment. Log into teacher account, open the submission.

Expected:
- `aiWrittenPercent >= 70`
- At least one span stored with `pAi >= 0.6` (query DB or inspect model in UI if spans surfaced)

If spans not yet surfaced in UI, verify at DB / service layer via:
```bash
./mvnw -q test -Dtest=EssayDetectorServiceSmokeTest
```
(Optional — only if we have that test; skip if not.)

- [ ] **Step 3: Promote model artifacts to git**

```bash
cd D:/github/academic-integrity-platform
git add src/main/resources/models/essay_model.onnx src/main/resources/models/essay_tokenizer/ ml/eval/results/essay/metrics.json
git commit -m "ml: promote essay detector v3 artifacts (passes gate + smoke test)"
```

- [ ] **Step 4: Stop the app, final status check**

Run: `cd ml && ./.venv/Scripts/python.exe diagnose_essay_v4.py`
Expected: all OK, exit 0.

Run: `git log --oneline -10`
Expected: see the chain of v3 commits on main.

---

## Task 10: Update project memory + close out

**Files:**
- Update: `C:\Users\Nardo\.claude\projects\D--github-academic-integrity-platform\memory\project_diploma_key_points.md`

- [ ] **Step 1: Append v3 section**

Append after the v2 section in `project_diploma_key_points.md`:

```
### Essay Detector v3 (2026-04-20)
- **Dataset:** DAIGT v2 (primary, ~20k/class) + RAID adversarial (5k/class) + HC3 (5k) + GPT-wiki-intro (5k), balanced to 35k/class, stratified split with dedicated `test_adversarial.csv` (RAID holdout)
- **Training:** DistilBERT, max_len=384, batch=8 + grad_accum=2, 3 epochs, seed=42
- **Metrics v3:** (fill from ml/eval/results/essay/metrics.json after train)
- **Inference:** chunk-and-aggregate — window 384, stride 320, trimmed-mean(0.1)*0.6 + max*0.4, per-chunk P(AI) spans for UI highlighting
- **v2 → v3 fix:** v2 F1=0.978 on HC3+GPT-wiki but P(AI)=0.000 on real ChatGPT 5-paragraph essays (distribution gap). v3 adds DAIGT + RAID adversarial data.
```

- [ ] **Step 2: No commit needed (memory file is outside repo).**

---

## Done criteria

- All 10 tasks' checkboxes ticked.
- `ml/diagnose_essay_v4.py` exits 0.
- `metrics.json` shows test_overall F1 ≥ 0.90, test_adversarial F1 ≥ 0.80, no per-source regression > 5 pts.
- Live web-form smoke test on an AI essay returns `aiWrittenPercent ≥ 70` with at least one span `pAi ≥ 0.6`.
- Memory updated with v3 numbers.
