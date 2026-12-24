# Detector benchmark — essay (real)
- Samples: **5000**  (AI=2000, human=3000, AI rate=40%)
- False-positive budget: <= 2%

## Threshold sweep

| thr | TP | FP | TN | FN | precision | recall | FPR | F1 | acc |
|----:|---:|---:|---:|---:|----------:|-------:|----:|---:|----:|
| 0.30 | 1999 | 261 | 2739 | 1 | 0.885 | 1.000 | 0.087 | 0.938 | 0.948 |
| 0.35 | 1999 | 257 | 2743 | 1 | 0.886 | 1.000 | 0.086 | 0.939 | 0.948 |
| 0.40 | 1999 | 251 | 2749 | 1 | 0.888 | 1.000 | 0.084 | 0.941 | 0.950 |
| 0.45 | 1999 | 246 | 2754 | 1 | 0.890 | 1.000 | 0.082 | 0.942 | 0.951 |
| 0.50 | 1999 | 243 | 2757 | 1 | 0.892 | 1.000 | 0.081 | 0.942 | 0.951 |
| 0.55 | 1999 | 240 | 2760 | 1 | 0.893 | 1.000 | 0.080 | 0.943 | 0.952 |
| 0.60 | 1999 | 238 | 2762 | 1 | 0.894 | 1.000 | 0.079 | 0.944 | 0.952 |
| 0.65 | 1999 | 232 | 2768 | 1 | 0.896 | 1.000 | 0.077 | 0.945 | 0.953 |
| 0.70 | 1999 | 206 | 2794 | 1 | 0.907 | 1.000 | 0.069 | 0.951 | 0.959 |
| 0.75 | 1998 | 197 | 2803 | 2 | 0.910 | 0.999 | 0.066 | 0.953 | 0.960 |
| 0.80 | 1998 | 195 | 2805 | 2 | 0.911 | 0.999 | 0.065 | 0.953 | 0.961 |
| 0.85 | 1998 | 189 | 2811 | 2 | 0.914 | 0.999 | 0.063 | 0.954 | 0.962 |
| 0.90 | 1998 | 184 | 2816 | 2 | 0.916 | 0.999 | 0.061 | 0.956 | 0.963 |
| 0.95 | 1998 | 174 | 2826 | 2 | 0.920 | 0.999 | 0.058 | 0.958 | 0.965 | <==

## Recommended operating point: threshold = **0.95**

- precision ** 92.0%**, recall ** 99.9%**, FPR **  5.8%**, F1 0.958, accuracy  96.5%
- **174 humans wrongly flagged** (false positives), **2 AI works missed** (false negatives)

### vs default threshold 0.50
- 0.50 → FP **243** (FPR   8.1%), recall 100.0%
- 0.95 → FP **174** (FPR   5.8%), recall  99.9%
- **69 fewer wrongful accusations** by moving the threshold (cost: 1 more AI missed)

## Per-source accuracy (at recommended threshold)

| source | label | n | accuracy |
|--------|:-----:|--:|---------:|
| HC3/finance | AI | 426 |  96.5% |
| HC3/medicine | AI | 123 |  95.9% |
| HC3/open_qa | human | 174 |  94.8% |
| HC3/reddit_eli5 | human | 2675 |  96.6% |
| HC3/wiki_csai | human | 85 |  90.6% |
| gpt_wiki_intro | human | 1517 |  96.9% |

## Hardest cases
- example false positives (human → flagged AI), ids: [7, 9, 49, 66, 90]
- example false negatives (AI → passed as human), ids: [523, 4230]

_Read FP first: those are the students you'd wrongly accuse. The recommended threshold is chosen to keep that rate within budget._