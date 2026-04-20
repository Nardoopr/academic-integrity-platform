# 📊 Метрикалар мен нәтижелер

[[ML-Overview|← ML шолу]]

## Салыстыру кестесі

| Метрика | Эссе (DistilBERT) | Код (TF-IDF+LogReg) |
|---------|:-----------------:|:--------------------:|
| **Accuracy** | 97.80% | 87.98% |
| **Precision** | 95.90% | 93.61% |
| **Recall** | 99.87% | 81.53% |
| **F1-score** | **97.84%** | **87.15%** |
| **ROC-AUC** | **99.90%** | **93.86%** |

> Эссе моделі HC3 (Q&A) + GPT-wiki-intro (эссе/статья) екі доменінде оқытылған.

> Дереккөздер: `ml/eval/results/essay/metrics.json`, `ml/eval/results/code/metrics.json`

## Визуализация

Суреттер:
- 📊 `ml/eval/results/essay/confusion_matrix.png`
- 📈 `ml/eval/results/essay/roc_curve.png`
- 📊 `ml/eval/results/code/confusion_matrix.png`
- 📈 `ml/eval/results/code/roc_curve.png`

## Бар шешімдермен салыстыру

| Шешім | F1 (эссе) | Тегін | Код | Локалды |
|-------|:---------:|:-----:|:---:|:-------:|
| **Бізде** | **97.84%** | ✅ | ✅ | ✅ |
| Turnitin AI | ~88% | ❌ ($3/студент) | ❌ | ❌ |
| GPTZero | ~83% | ❌ ($10/ай) | ❌ | ❌ |
| Originality.ai | ~88% | ❌ ($0.01/100) | ❌ | ❌ |
| DetectGPT | ~75% | ✅ | ❌ | ✅ |

## Интерпретация

### Эссе моделі неге жоғары?
- HC3 датасеті нақты GPT-3.5-тен жиналған
- DistilBERT семантикалық ерекшеліктерді жақсы ұстайды
- 12K оқу + қосымша домендер (gpt_wiki_intro, m4) — теңдестірілген

### Код моделі неге төменірек?
- Код жазудың стильі адамдар арасында өте әртүрлі
- AI код адам кодына жақынырақ (PEP8 standard)
- 87% — бұл да жоғары нәтиже, бірақ эссе-ден төмен

## Confusion Matrix (эссе)

```
                Predicted
              Human    AI
Actual Human   [TP]   [FN]
       AI      [FP]   [TN]
```

Түпнұсқа нәтижелер: `ml/eval/results/essay/metrics.json`

## Метрикалар формулалары

$$\text{Precision} = \frac{TP}{TP + FP}$$

$$\text{Recall} = \frac{TP}{TP + FN}$$

$$\text{F1} = 2 \cdot \frac{P \cdot R}{P + R}$$

$$\text{ROC-AUC} = \int_0^1 TPR(FPR) \, d(FPR)$$

#ml #metrics #results
