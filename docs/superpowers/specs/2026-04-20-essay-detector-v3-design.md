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
- **Perplexity / LM-score ensemble** — deferred to v4. Rationale: doubles model footprint (another ~500 MB ONNX or network call to Ollama), requires calibration of two scores against a labeled validation set we don't yet have, and modern LLMs generate low-perplexity text (so the signal is weaker than it used to be). Defensible sequence for thesis / patent: first prove the single classifier is adversarially robust, then add ensemble only if measured attack success > 30 %.
- **Full attention visualization** — deferred to v4. Chunk/sentence-level P(AI) highlighting (included in v3, see "Long-document inference" below) already gives teachers actionable per-paragraph flags, which is the real UX need. Token-level attention heatmaps are a weak proxy for AI-ness and require changes to the ONNX export and Java inference path.
- Calibration of feedback thresholds (20/40/60/80 %) against ROC curve — separate follow-up once v3 metrics are final.
- Retraining the code detector — out of scope.
- Rewriting `EssayDetectorService.java` (internal changes only; the service gains `analyzeDetailed()` — see below).

## Approach

Add **DAIGT v2** ("LLM — Detect AI Generated Text", Kaggle competition dataset available on HuggingFace) as the primary source of essay-format samples, then re-fine-tune DistilBERT on a mixed, balanced dataset.

DAIGT v2 is chosen because (a) it targets this exact detection task, (b) its distribution is argumentative student essays (including paraphrased and humanized variants), (c) it's widely used as a benchmark — justifiable for both diploma and patent prior-art discussion.

### Dataset composition (v3)

Target: **70 000 balanced samples** (35k human / 35k AI) after merge, dedupe, and downsample. Increase from earlier 60k to absorb adversarial subset.

Per-source sampling budget (before balancing):

| Source              | Max rows (each label)     | Role                                                                  |
| ------------------- | ------------------------- | --------------------------------------------------------------------- |
| DAIGT v2            | up to 20k human + 20k AI  | Primary — 5-paragraph argumentative essays (both sides)               |
| **RAID (adversarial)** | up to 5k human + 5k AI | **New — paraphrased / humanized AI, captures cheating-style edits**   |
| HC3                 | up to 5k human + 5k AI    | Keep Q&A coverage already learned                                     |
| GPT-wiki-intro      | up to 5k human + 5k AI    | Keep encyclopedic coverage already learned                            |

`liamdugan/raid` is used as the adversarial source — it is the published RAID benchmark (ACL 2024), contains paraphrased, humanized, and perturbed AI texts with ground-truth labels, and is cited precisely for this problem. If RAID loading fails at download time, fall back to `Hello-SimpleAI/HC3-adversarial` + DAIGT's `persuade_corpus` paraphrased subset.

After merging and dedup, downsample each class to 35k, preserving per-source proportions. Target final composition per class: ≈ 20k DAIGT + 5k RAID + 5k HC3 + 5k GPT-wiki.

Split: **train 80 % / val 10 % / test 10 %**, stratified by `(source, label)`. Additionally, carve a **dedicated `test_adversarial.csv`** from the RAID portion (2k held-out RAID samples never seen in train/val) — this is the true robustness metric.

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

### Long-document inference (chunk-and-aggregate)

Training still uses `max_length = 384` per sample. **Production inference** processes arbitrarily long essays via chunking:

1. Tokenize the full text once.
2. Slide a 384-token window with **stride 320** (64-token overlap to preserve cross-boundary context).
3. Run the model on each window → produces `P(AI)` per chunk.
4. Aggregate to a document-level score:
   - `doc_score = 0.6 * trimmed_mean(chunk_scores, trim=0.1) + 0.4 * max(chunk_scores)`
   - Trimmed mean dampens outlier chunks (e.g. a quoted sentence); max ensures a single strongly AI paragraph still raises the doc score. Weights tuned on val set; exposed as a constant.
5. Keep the per-chunk scores and their character offsets for UI highlighting.

### Sentence-/chunk-level explainability

`EssayDetectorService.analyzeDetailed(text)` returns, in addition to the document-level score:

```
List<Span> spans  // each span: { startChar, endChar, pAi, text }
```

Each span corresponds to one inference chunk mapped back to character offsets in the original essay. The UI renders spans with `P(AI) ≥ 0.6` with a red background, `0.3–0.6` yellow, below 0.3 neutral — giving teachers a direct per-paragraph view. No attention-weight extraction, no ONNX export changes: chunk-level scores are sufficient for the explainability UX.

The existing `analyze(text)` method keeps its current contract (returns aggregate only) for backward compatibility with `SubmissionAnalysisService`. Switching the submission pipeline to call `analyzeDetailed` and persisting the spans is a small follow-up once the model is validated.

### Acceptance criteria

Before promoting v3 to `src/main/resources/models/`:

1. `python ml/diagnose_essay_v4.py` — every `GPT_*` sample returns `P(AI) ≥ 0.7`; every `HUMAN_*` sample returns `P(AI) ≤ 0.3`. Scripts must test both the raw 384-token inference path and the chunked long-document path on a > 500-word essay.
2. `metrics.json` on the stratified test set: F1 ≥ 0.90, ROC-AUC ≥ 0.95.
3. **Adversarial robustness**: on `test_adversarial.csv` (held-out RAID), F1 ≥ 0.80 and false-negative rate on paraphrased AI ≤ 25 %. This is the metric that matters for anti-cheating.
4. No per-source regression: F1 on HC3 and GPT-wiki slices ≥ v2 − 5 pts.
5. Java smoke test: submit one 800-word ChatGPT essay through the web form, verify `aiWrittenPercent > 70` and at least one span has `pAi ≥ 0.6`.

Gate: all five must pass. If any fails, iterate on preprocessing / hyperparameters before promoting.

## Changes

### New files

- `ml/scripts/download_daigt.py` — fetch DAIGT v2 from HuggingFace to `ml/data/raw/daigt/`.
- `ml/scripts/download_raid.py` — fetch `liamdugan/raid` adversarial subset to `ml/data/raw/raid/`.
- `ml/scripts/prepare_essay_dataset_v3.py` — merge four sources, dedupe, balance, stratified split, write `ml/data/processed/essay_v3/{train,val,test,test_adversarial}.csv`.
- `docs/superpowers/specs/2026-04-20-essay-detector-v3-design.md` — this file.

### Modified files

- `ml/train/train_essay_bert.py` — point `DATA` to `essay_v3`, set `MAX_LENGTH = 384`, `BATCH_SIZE = 8` with `gradient_accumulation_steps = 2`, `EPOCHS = 3`. Evaluate on both `test` and `test_adversarial` splits, write per-source F1 breakdown to `metrics.json`.
- `ml/export/export_essay_to_onnx.py` — no logic change; re-run after retrain.
- `ml/diagnose_essay_v4.py` — formalize as acceptance gate: tests both single-pass and chunk-aggregated inference paths; exits non-zero on any failure.
- `src/main/java/com/academic/platform/service/EssayDetectorService.java` — **add** `analyzeDetailed(String)` returning aggregate score + `List<Span>` (per-chunk offsets and scores). Implement chunk-and-aggregate (stride 320, trimmed-mean + max aggregation). Existing `analyze(String)` keeps current contract by delegating to `analyzeDetailed` and returning only the aggregate.
- `src/main/java/com/academic/platform/dto/DetectionResult.java` (or a new `DetectionDetail` DTO) — add optional `spans` field.

### Artifacts replaced (after acceptance passes)

- `src/main/resources/models/essay_model.onnx`
- `src/main/resources/models/essay_tokenizer/*`
- `ml/eval/results/essay/metrics.json`

## Risks

1. **DAIGT licensing.** Kaggle dataset terms and source licenses vary per sub-corpus. Before patent filing, audit each component's license. Acceptable for research / thesis today; block patent submission until cleared. (Tracked in patent-audit track.)
2. **Distribution over-correction.** Mixing only 20 % HC3 + 20 % GPT-wiki might cause v3 to regress on Q&A-style AI text. The test set includes all three sources — regression will be visible before promoting. Mitigation: if HC3/GPT-wiki per-source F1 drops > 5 pts vs v2, rebalance ratios.
3. **`max_length = 384` memory.** fp16 + batch 8 + grad-accum 2 is tested-safe on 4 GB GPUs for DistilBERT; fallback is batch 4 + grad-accum 4.
4. **ONNX size grows with seq length** — no, seq is a runtime input dim, not baked into the graph. Model file stays ~256 MB.
5. **RAID dataset access.** `liamdugan/raid` requires HF hub access and is large (~5 GB full). Script pulls only the subset we need (paraphrased + humanized English essays) to stay under ~500 MB. Fallback path documented in `download_raid.py`.
6. **Chunk aggregation weights (0.6 / 0.4).** Picked as a sensible default; may over- or under-weight one signal. Mitigation: `prepare_essay_dataset_v3.py` produces a `val_long.csv` of > 500-word essays; use it to grid-search aggregation weights post-train, store chosen values as constants.

## Follow-ups (out of scope here)

- **v4 — Perplexity/LM ensemble.** Combine classifier with a perplexity signal (GPT-2 or local Ollama model) via a learned combiner trained on a held-out adversarial set. Only worth building if v3's measured adversarial F1 proves insufficient.
- **v4 — Full attention visualization.** Export DistilBERT with `output_attentions=True`, wire token-level heatmap into the teacher UI.
- Calibrate feedback thresholds (20 / 40 / 60 / 80 %) against the v3 ROC curve.
- Add multilingual support (separate detector or switch base to `xlm-roberta-base`).
- int8 quantization of the ONNX model (256 MB → ~65 MB).
- Wire `analyzeDetailed` + spans through `SubmissionAnalysisService`, persist spans, render them in the teacher submission view.
