"""Test ONNX model with real HC3 test examples."""
import csv
from pathlib import Path
import numpy as np
import onnxruntime as ort
from transformers import AutoTokenizer

ROOT = Path(__file__).resolve().parent.parent
MODEL = ROOT / "src/main/resources/models/essay_model.onnx"
TOK = ROOT / "src/main/resources/models/essay_tokenizer"
TEST = ROOT / "ml/data/processed/essay/test.csv"


def softmax(x):
    e = np.exp(x - x.max())
    return e / e.sum()


tok = AutoTokenizer.from_pretrained(str(TOK))
sess = ort.InferenceSession(str(MODEL), providers=["CPUExecutionProvider"])

rows = list(csv.DictReader(open(TEST, encoding="utf-8")))
# Take 20 random samples, 10 each class
import random
random.seed(42)
h = [r for r in rows if r["label"] == "0"]
a = [r for r in rows if r["label"] == "1"]
sample = random.sample(h, 10) + random.sample(a, 10)

correct = 0
hist = {"0": [], "1": []}
for r in sample:
    enc = tok(r["text"], truncation=True, max_length=256, add_special_tokens=True)
    ids = np.array([enc["input_ids"]], dtype=np.int64)
    attn = np.array([enc["attention_mask"]], dtype=np.int64)
    logits = sess.run(None, {"input_ids": ids, "attention_mask": attn})[0][0]
    probs = softmax(logits)
    pred = int(np.argmax(probs))
    true = int(r["label"])
    ok = pred == true
    correct += ok
    hist[r["label"]].append(float(probs[1]))
    print(f"true={true} pred={pred} P(AI)={probs[1]:.3f} logits={logits} {'OK' if ok else 'WRONG'}")

print(f"\nAccuracy: {correct}/{len(sample)}")
print(f"Mean P(AI) for true human: {np.mean(hist['0']):.3f}")
print(f"Mean P(AI) for true AI:    {np.mean(hist['1']):.3f}")
