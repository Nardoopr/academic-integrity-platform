# Detector benchmark — code (real)
- Samples: **5000**  (AI=2000, human=3000, AI rate=40%)
- False-positive budget: <= 5%

## Threshold sweep

| thr | TP | FP | TN | FN | precision | recall | FPR | F1 | acc |
|----:|---:|---:|---:|---:|----------:|-------:|----:|---:|----:|
| 0.30 | 1795 | 588 | 2412 | 205 | 0.753 | 0.897 | 0.196 | 0.819 | 0.841 |
| 0.35 | 1755 | 429 | 2571 | 245 | 0.804 | 0.877 | 0.143 | 0.839 | 0.865 |
| 0.40 | 1713 | 321 | 2679 | 287 | 0.842 | 0.857 | 0.107 | 0.849 | 0.878 |
| 0.45 | 1678 | 230 | 2770 | 322 | 0.879 | 0.839 | 0.077 | 0.859 | 0.890 |
| 0.50 | 1630 | 167 | 2833 | 370 | 0.907 | 0.815 | 0.056 | 0.859 | 0.893 |
| 0.55 | 1593 | 126 | 2874 | 407 | 0.927 | 0.796 | 0.042 | 0.857 | 0.893 | <==
| 0.60 | 1548 | 89 | 2911 | 452 | 0.946 | 0.774 | 0.030 | 0.851 | 0.892 |
| 0.65 | 1518 | 58 | 2942 | 482 | 0.963 | 0.759 | 0.019 | 0.849 | 0.892 |
| 0.70 | 1478 | 43 | 2957 | 522 | 0.972 | 0.739 | 0.014 | 0.840 | 0.887 |
| 0.75 | 1441 | 25 | 2975 | 559 | 0.983 | 0.721 | 0.008 | 0.832 | 0.883 |
| 0.80 | 1398 | 20 | 2980 | 602 | 0.986 | 0.699 | 0.007 | 0.818 | 0.876 |
| 0.85 | 1344 | 11 | 2989 | 656 | 0.992 | 0.672 | 0.004 | 0.801 | 0.867 |
| 0.90 | 1274 | 8 | 2992 | 726 | 0.994 | 0.637 | 0.003 | 0.776 | 0.853 |
| 0.95 | 1168 | 4 | 2996 | 832 | 0.997 | 0.584 | 0.001 | 0.736 | 0.833 |

## Recommended operating point: threshold = **0.55**

- precision ** 92.7%**, recall ** 79.7%**, FPR **  4.2%**, F1 0.857, accuracy  89.3%
- **126 humans wrongly flagged** (false positives), **407 AI works missed** (false negatives)

### vs default threshold 0.50
- 0.50 → FP **167** (FPR   5.6%), recall  81.5%
- 0.55 → FP **126** (FPR   4.2%), recall  79.7%
- **41 fewer wrongful accusations** by moving the threshold (cost: 37 more AI missed)

## Per-source accuracy (at recommended threshold)

| source | label | n | accuracy |
|--------|:-----:|--:|---------:|
| code | human | 5000 |  89.3% |

## Hardest cases
- example false positives (human → flagged AI), ids: [19, 22, 57, 68, 175]
- example false negatives (AI → passed as human), ids: [1, 6, 18, 20, 38]

_Read FP first: those are the students you'd wrongly accuse. The recommended threshold is chosen to keep that rate within budget._