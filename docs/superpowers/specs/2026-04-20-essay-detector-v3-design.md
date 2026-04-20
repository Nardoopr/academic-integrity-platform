# Essay Detector v3 — Fix Distribution Gap

**Date:** 2026-04-20
**Status:** Design approved, ready for implementation plan
**Author:** Academic Integrity Platform team

## Problem

Essay detector v2 (DistilBERT, trained 2026-04-19) reports F1 = 0.978 and ROC-AUC = 0.999 on its held-out test set, but **systematically misclassifies real ChatGPT essays as human with high confidence** in production.

### Evidence (reproduced 2026-04-20 via `ml/diagnose_essay_v4.py`)

| Sample                            | P(AI) | Logits [human, ai] | Expected | Actual   |
| --------------------------------- | ----- | ------------------ | -------- | -------- |
| ChatGPT 5-paragraph argumentative | 0.000 | [+3.75, −3.93]     | AI       | HUMAN ❌ |
| ChatGPT "humanized" style         | 0.000 | [+4.53, −4.77]     | AI       | HUMAN ❌ |
| ChatGPT paraphrased essay         | 0.000 | [+4.47, −4.79]     | AI       | HUMAN ❌ |
| Real human student essay          | 0.084 | [+1.07, −1.32]     | HUMAN    | HUMAN ✅ |

Logits of ~+4 on the human class show the model is not uncertain — it is **confidently wrong**.

### Root cause

The training data does not cover the production distribution:

- **HC3** (2023) — Q&A format (`Question: …` → `Answer: …`), explanatory / encyclopedic style.
- **GPT-wiki-intro** — Wikipedia lead paragraphs, topic-opening encyclopedic style.

Neither contains the format that matters in the application: **5-paragraph argumentative student essays** (thesis → arguments → conclusion), which is exactly what students submit and what ChatGPT produces when asked "write an essay about X".

The 0.978 F1 is real — for its own test distribution. It has no bearing on production because the production distribution is out-of-sample for the training set. This is a textbook train/serve distribution shift, not a model-capacity problem.

## Goals

1. Detector returns `P(AI) ≥ 0.7` on ≥ 90 % of straightforward ChatGPT 5-paragraph essays.
2. Detector keeps `P(AI) ≤ 0.3` on human student essays (no regression on the one sample where v2 already works).
3. Reported test-set metrics are honest — the held-out set must include essay-format samples, not only HC3 / GPT-wiki-intro samples.
4. Training remains reproducible on a GTX 1650 (≤ 4 GB VRAM) within ~1 hour.
5. No Java inference changes required (model contract stays identical: input_ids + attention_mask → 2-class logits).

## Non-goals (explicit)

- Russian / Kazakh support — tokenizer is English-only; separate track.
- Ensemble / calibration of feedback thresholds — separate follow-up after v3 works.
- Retraining the code detector — out of scope.
- Rewriting `EssayDetectorService.java`.

## Approach

Add **DAIGT v2** ("LLM — Detect AI Generated Text", Kaggle competition dataset available on HuggingFace) as the primary source of essay-format samples, then re-fine-tune DistilBERT on a mixed, balanced dataset.

DAIGT v2 is chosen because (a) it targets this exact detection task, (b) its distribution is argumentative student essays (including paraphrased and humanized variants), (c) it's widely used as a benchmark — justifiable for both diploma and patent prior-art discussion.

### Dataset composition (v3)

Target: **60 000 balanced samples** (30k human / 30k AI) after merge, dedupe, and downsample.

Per-source sampling budget (before balancing):

| Source         | Max rows (each label) | Role                                                        |
| -------------- | --------------------- | ----------------------------------------------------------- |
| DAIGT v2       | up to 20k human + 20k AI | Primary — 5-paragraph argumentative essays (both sides)  |
| HC3            | up to 5k human + 5k AI   | Keep Q&A coverage already learned                        |
| GPT-wiki-intro | up to 5k human + 5k AI   | Keep encyclopedic coverage already learned               |

After merging and dedup, downsample each class to 30k, preserving per-source proportions as closely as possible. Target final composition per class: ≈ 20k DAIGT + ≈ 5k HC3 + ≈ 5k GPT-wiki.

Split: **train 80 % / val 10 % / test 10 %**, stratified by `(source, label)` so DAIGT essays appear in the test set — metrics become honest for the production distribution.

### Preprocessing rules

- 300 – 4000 characters (raise lower bound from 200 → 300; ChatGPT essays are longer than HC3 answers).
- Deduplicate on normalized text.
- Strip surrounding whitespace; keep internal paragraph structure.
- Balanced class downsample after merge.

### Model & training

- Base: `distilbert-base-uncased` (unchanged).
- **`max_length = 384`** (up from 256) — current truncation caps 5-paragraph essays mid-body 2.
- `batch_size = 8`, gradient accumulation 2 (effective 16) — fits GTX 1650 with fp16 at seq 384.
- 3 epochs, lr = 2e-5, weight decay 0.01, seed = 42.
- id2label = `{0: "human", 1: "ai"}` (unchanged — Java code depends on this).

### Acceptance criteria

Before promoting v3 to `src/main/resources/models/`:

1. `python ml/diagnose_essay_v4.py` — every `GPT_*` sample returns `P(AI) ≥ 0.7`; every `HUMAN_*` sample returns `P(AI) ≤ 0.3`.
2. `metrics.json` on DAIGT-inclusive test set: F1 ≥ 0.90, ROC-AUC ≥ 0.95.
3. Java app starts and inference works (smoke test — submit one essay, check `ai_written_percent` is non-zero for a known AI essay).

Gate: all three must pass. If any fails, iterate on preprocessing / hyperparameters before promoting.

## Changes

### New files

- `ml/scripts/download_daigt.py` — fetch DAIGT v2 from HuggingFace to `ml/data/raw/daigt/`.
- `ml/scripts/prepare_essay_dataset_v3.py` — merge three sources, dedupe, balance, stratified split, write to `ml/data/processed/essay_v3/{train,val,test}.csv`.
- `docs/superpowers/specs/2026-04-20-essay-detector-v3-design.md` — this file.

### Modified files

- `ml/train/train_essay_bert.py` — point `DATA` to `essay_v3`, set `MAX_LENGTH = 384`, `BATCH_SIZE = 8` with `gradient_accumulation_steps = 2`, `EPOCHS = 3`.
- `ml/export/export_essay_to_onnx.py` — no logic change; re-run after retrain.
- `ml/diagnose_essay_v4.py` — formalize as acceptance gate (exit non-zero if any case fails thresholds).

### Artifacts replaced (after acceptance passes)

- `src/main/resources/models/essay_model.onnx`
- `src/main/resources/models/essay_tokenizer/*`
- `ml/eval/results/essay/metrics.json`

## Risks

1. **DAIGT licensing.** Kaggle dataset terms and source licenses vary per sub-corpus. Before patent filing, audit each component's license. Acceptable for research / thesis today; block patent submission until cleared. (Tracked in patent-audit track.)
2. **Distribution over-correction.** Mixing only 20 % HC3 + 20 % GPT-wiki might cause v3 to regress on Q&A-style AI text. The test set includes all three sources — regression will be visible before promoting. Mitigation: if HC3/GPT-wiki per-source F1 drops > 5 pts vs v2, rebalance ratios.
3. **`max_length = 384` memory.** fp16 + batch 8 + grad-accum 2 is tested-safe on 4 GB GPUs for DistilBERT; fallback is batch 4 + grad-accum 4.
4. **ONNX size grows with seq length** — no, seq is a runtime input dim, not baked into the graph. Model file stays ~256 MB.

## Follow-ups (out of scope here)

- Calibrate feedback thresholds (20 / 40 / 60 / 80 %) against the v3 ROC curve.
- Add multilingual support (separate detector or switch base to `xlm-roberta-base`).
- Ensemble with a perplexity-based detector for robustness against paraphrasing attacks.
- int8 quantization of the ONNX model (256 MB → ~65 MB).
