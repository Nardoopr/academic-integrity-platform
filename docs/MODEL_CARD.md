# Model card

What the detectors do, how they were measured and where they fail. False-positive rates marked * are derived from precision and recall on balanced test sets.

## Models

| File | Task | Model |
|---|---|---|
| `essay_model.onnx` | English essays | DistilBERT, version 4 |
| `gpt2_lm.onnx` | English essays | GPT-2 124M, int8, not fine-tuned |
| `code_model.onnx` | Python code | TF-IDF and logistic regression |

A logistic regression combines the first two. Its coefficients and metrics are in [`essay_ensemble.json`](../src/main/resources/models/essay_ensemble.json).

## Essay ensemble

Threshold 0.5, balanced subsamples of 500 standard and 400 adversarial texts.

| Test | Model | Precision | Recall | F1 | False positives* |
|---|---|---:|---:|---:|---:|
| Standard | DistilBERT | 0.886 | 0.992 | 0.936 | 12.8% |
| Standard | Ensemble | 0.950 | 0.984 | 0.967 | 5.2% |
| Adversarial | DistilBERT | 0.831 | 0.985 | 0.902 | 20.0% |
| Adversarial | Ensemble | 0.919 | 0.960 | 0.939 | 8.5% |

### At the production threshold (0.85)

A separate check on 18 September 2026 used 100 texts per set, 50 human and 50 AI:

| Test | AI found | Humans wrongly flagged |
|---|---:|---:|
| Standard | 47 of 50 | 4 of 50 (8%) |
| Adversarial | 40 of 50 | 2 of 50 (4%) |

The samples are small: for 4 of 50, the 95% interval is roughly 3% to 19%. They do not support a promise of a 1% false-positive rate.

## DistilBERT v4 by source

Text is cut to 384 tokens and the threshold is 0.5. Full files are in [`ml/eval/results`](../ml/eval/results).

| Test set | Texts | F1 | False positives* |
|---|---:|---:|---:|
| All sources | 6,400 | 0.949 | 9.5% |
| DAIGT | 2,681 | 0.987 | 2.3% |
| HC3 | 710 | 0.961 | 7.8% |
| GPT-wiki-intro | 714 | 0.920 | 17.1% |
| RAID | 2,295 | 0.919 | 14.9% |
| Adversarial (v4 set) | 2,000 | 0.897 | 20.2% |
| Adversarial (older v3 set) | 2,000 | 0.784 | 45.1% |

**Version 4 is not better everywhere.** On the older v3 adversarial set, v3 scored F1 0.932 with 12.5% false positives. Version 4 was trained on a different mix of texts and lost ground there.

## Code detector

6,000 Python samples, threshold 0.5: precision 0.936, recall 0.815, F1 0.872. In a 5,000-sample benchmark, the production threshold of 0.75 gave 0.8% false positives and 72% recall.

## Known problems

- The project's own `HUMAN_STUDENT` sample scores 0.94 and is wrongly flagged.
- The tests share sources with the training data. There is no evaluation on real coursework, on newer text generators or on non-native English writers.
- Authorship comparison was calibrated on blog posts, not on student essays.
- The risk score is a sum of hand-set weights, not a probability of misconduct.

## Use

Use the score to decide which work deserves a conversation with the student. Do not use it as the only basis for a grade or a disciplinary decision.
